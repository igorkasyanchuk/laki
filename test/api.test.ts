// The daemon's API beyond the happy paths: errors, tabs and sessions, files, images and open in, the daemon's start,
// timers, the view's sends (remote access: api-remote.test.ts; workspaces and projects: api-workspaces.test.ts)
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { basename, dirname, extname, join } from 'node:path'
import { test } from 'node:test'
import WebSocket from 'ws'
import { TAB_ENV } from '../src/shared/env.ts'
import { connect, CURSOR_APP, daemonCmd, fresh, shared, until, sleep } from './helpers.ts'

const world = shared() // one daemon for this file's plain tests (helpers.ts shared); the ones with an env or a restart take fresh
test('errors name what is wrong: methods, lookups, the WebSocket', async t => {
  const rig = await world(t)
  await assert.rejects(rig.rpc('frob'), /unknown method frob/)
  await assert.rejects(rig.rpc('constructor'), /unknown method constructor/) // not an inherited key
  assert.equal((await fetch(`http://127.0.0.1:${rig.info().port}/`)).status, 404)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'feat b' })
  await assert.rejects(rig.rpc('send', { target: 'feat', text: 'x' }), /feat matches 2 workspaces/)
  await assert.rejects(rig.rpc('send', { target: 'nope', text: 'x' }), /no workspace nope/)
  await assert.rejects(rig.rpc('send', { target: 'feat-a', text: 'x' }), /no tab \(agent\) in feat-a/)
  await assert.rejects(rig.rpc('send', { target: 'feat-b/9', text: 'x' }), /no tab 9 in feat-b/)
  await assert.rejects(rig.rpc('tabSet', { id: 'nope' }), /no tab nope/)
  await assert.rejects(rig.rpc('wsNew', { project: 'nope' }), /no project nope/)
  assert.equal(await rig.rpc('input', { tab: 'nope', data: 'x' }), null)
  assert.equal(await rig.rpc('hook', { tab: 'nope', state: 'idle' }), null)
  const shell = await rig.tab(b.id, 'shell')
  assert.equal((await rig.rpc('send', { target: 'feat-b/1', text: 'echo by-number' })).tab, shell.id) // a tab by its number
  // over the WebSocket: errors come back as replies; junk is ignored
  const c = await rig.connect()
  c.ws.send('not json')
  await assert.rejects(c.call('frob'), /unknown method frob/)
  await assert.rejects(c.call('attach', { tab: 'nope' }), /no session nope/)
  const first = c.call('attach', { tab: shell.id })
  const second = c.call('attach', { tab: shell.id, cols: 80, rows: 20 })
  // the older one is superseded, unless its snapshot went out before the newer one arrived
  await first.then(() => {}, e => assert.match(e.message, /superseded by a newer attach/))
  assert.equal((await second).cols, 80)
  assert.equal(await c.call('ping'), 'pong')
  c.close()
})

test('API 263: a local socket says its token in its first message ({ auth }) or Authorization: Bearer, none in the URL (refused, 4400); a wrong or missing one closed 4401; the app\'s token so is the app', async t => {
  const rig = await world(t)
  const { port, token } = rig.info()
  await rig.rpc('settingsSet', { env: { GH_TOKEN: 'fake-secret-ws' } })
  // the app's window as api.ts connects: its view's secrets as they are (S3: the app's, never looked up)
  const app = await connect(rig, undefined, undefined, true, true)
  const st = await until(() => app.events.find(e => e.ev === 'state' && e.view), 'its state')
  assert.equal(st.view.settings.env.GH_TOKEN, 'fake-secret-ws', "the app's token in its first message: the app")
  assert.equal(await app.call('ping'), 'pong')
  app.close()
  const sock = (headers: Record<string, string> = {}) => new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers })
  const first = (ws: WebSocket) => new Promise<string>((res, rej) => (ws.once('message', m => res(String(m))), ws.once('close', (c, r) => rej(new Error(`${c} ${r}`)))))
  const closed = (ws: WebSocket) => new Promise<string>(res => ws.once('close', (c, r) => res(`${c} ${r}`)))
  const bearer = sock({ authorization: `Bearer ${rig.app || token}` })
  assert.match(await first(bearer), /"ev":"state"/, 'Authorization: Bearer')
  bearer.close()
  for (const said of [{ auth: 'nope' }, {}, 'not json']) {
    const w = sock()
    await new Promise(res => w.once('open', res))
    const end = closed(w)
    w.send(typeof said === 'string' ? said : JSON.stringify(said))
    assert.equal(await end, '4401 bad token', JSON.stringify(said))
  }
  assert.equal(await new Promise(res => sock({ authorization: 'Bearer nope' }).once('unexpected-response', (_q, r) => res(r.statusCode))), 401, 'a wrong Bearer: refused at the upgrade')
  // ?token= (before 263): refused, the right token too, closed saying why, never a view; logged as a refused socket
  const inUrl = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${rig.app || token}`)
  const said: string[] = []
  inUrl.on('message', m => said.push(String(m)))
  assert.equal(await closed(inUrl), '4400 a token in the URL is refused: send { auth } first')
  assert.deepEqual(said, [])
  await until(() => rig.out.includes('(a token in the URL)'), 'refusedWs')
  assert.ok(!rig.out.includes('fake-secret-ws'))
})

test("tabs: named by their task: a prompt's words, the first prompt typed, a command's words; never over a name you gave", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'Please fix the cart total rounding' })
  const first = await rig.tab(ws.id)
  assert.equal(first.name, 'claude') // the workspace's name says its task
  await rig.rpc('hook', { tab: first.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'and the tax too' } })
  assert.equal((await rig.tab(ws.id)).name, 'claude')
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'Please check the totals' })).name, 'claude: check the totals')
  // started without a prompt: its first prompt names it (claude's UserPromptSubmit, codex's first turn), once
  const cl = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  assert.equal(cl.name, 'claude 2')
  const prompt = (text: string) => rig.rpc('hook', { tab: cl.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: text } })
  await prompt('/clear') // a bare command says nothing
  assert.equal((await rig.tab(ws.id, 'claude 2')).id, cl.id)
  await prompt('Replying to my earlier message:\n> the cart is slow\n\ncan you add dark mode to the settings page') // a reply carried to it
  assert.ok(await rig.tab(ws.id, 'claude: add dark mode to the settings'))
  await prompt('now something else')
  assert.ok(await rig.tab(ws.id, 'claude: add dark mode to the settings'))
  const cx = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  await rig.rpc('hook', { tab: cx.id, state: 'done', payload: { type: 'agent-turn-complete', 'input-messages': ['review what claude did, focus on tests'] } })
  assert.ok(await rig.tab(ws.id, 'codex: review what claude did, focus'))
  // a name you gave stays
  const mine = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await rig.rpc('tabSet', { id: mine.id, name: 'claude 3' })
  await rig.rpc('hook', { tab: mine.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'write the docs' } })
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === mine.id).name, 'claude 3')
  const named = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'write tests', name: 'tests' })
  assert.equal(named.name, 'tests')
  // a command: its first words
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, cmd: '/usr/bin/env npm run dev --port 3000' })).name, 'env npm run')
  // a given name is trimmed; a workspace made without a prompt or a name (ws-<tail>): its first prompt names the
  // workspace, its tab keeps the agent's name
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'x', name: '  docs  ' })).name, 'docs')
  const bare = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  assert.match(bare.id, /^ws-/)
  const b1 = await rig.tab(bare.id)
  await rig.rpc('hook', { tab: b1.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'fix the login page' } })
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  assert.deepEqual([(await wsOf(bare.id)).name, (await rig.tab(bare.id)).name], ['fix the login page', 'claude'])
})

test("Local sessions: named after their prompt, or their agent's first prompt; never the folder's name, never over yours", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const say = async (ws: string, prompt: string) => rig.rpc('hook', { tab: (await rig.tab(ws)).id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
  // the folder's own, with a prompt: its words, not the folder's
  const own = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'claude', prompt: 'Please fix the cart total rounding' })
  assert.deepEqual([own.id, (await wsOf(own.id)).name], [p.id, 'fix the cart total rounding'])
  // beside it, no prompt: <folder>-<tail> until its agent's first prompt names it, once
  const next = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'claude' })
  assert.equal((await wsOf(next.id)).name, undefined)
  await say(next.id, '/model') // a bare command says nothing
  assert.equal((await wsOf(next.id)).name, undefined)
  await say(next.id, 'can you add dark mode to the settings page')
  assert.equal((await wsOf(next.id)).name, 'add dark mode to the settings')
  assert.equal((await rig.tab(next.id)).name, 'claude')
  // a name given, or a rename: kept
  const named = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'claude', name: 'Docs pass' })
  assert.equal((await wsOf(named.id)).name, 'Docs pass')
  const later = await rig.rpc('wsNew', { project: p.id, local: true, preset: 'claude' })
  await rig.rpc('wsSet', { id: later.id, name: 'mine' })
  await say(later.id, 'write the docs')
  assert.equal((await wsOf(later.id)).name, 'mine')
  // renamed back to its id (the folder's): yours too, no prompt names it again
  await rig.rpc('wsSet', { id: own.id, name: own.id })
  const t2 = await rig.rpc('tabNew', { ws: own.id, preset: 'claude' })
  await rig.rpc('hook', { tab: t2.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'write the docs' } })
  assert.equal((await wsOf(own.id)).name, undefined)
  await assert.doesNotReject(rig.rpc('wsNew', { project: p.id, local: true, preset: 'none', another: true, name: 42 })) // a name that isn't text: ignored
})

test('tabs: a command preset, numbered names, close, resize, detach, queue, codex Enter, interrupt, a gone folder', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { presets: [{ name: 'tests', agent: 'command', cmd: 'echo preset-ran; exec cat' }, { name: 'claude', agent: 'claude' }, { name: 'codex', agent: 'codex' }] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'tests' })
  const tab = await rig.tab(ws.id)
  assert.deepEqual([tab.name, tab.preset, tab.profile, tab.cmd], ['tests', 'custom', 'tests', 'echo preset-ran; exec cat'])
  await until(async () => (await rig.screen(tab.id)).includes('preset-ran'), 'the preset command')
  const t2 = await rig.rpc('tabNew', { ws: ws.id, preset: 'tests' })
  assert.equal(t2.name, 'tests 2')
  await rig.rpc('tabClose', { id: t2.id })
  assert.ok(!(await rig.rpc('state')).tabs.some((x: any) => x.id === t2.id))

  // resize reaches the program; a client that detaches hands the queries back
  const sh = await rig.rpc('tabNew', { ws: ws.id })
  await rig.rpc('resize', { tab: sh.id, cols: 100, rows: 40 })
  await rig.rpc('send', { target: sh.id, text: 'stty size' })
  await until(async () => (await rig.screen(sh.id)).includes('40 100'), 'the new size').catch(async e => {
    throw new Error(`${e.message}; its screen then: ${JSON.stringify(await rig.screen(sh.id))}`) // which half was lost: the size or the line
  })
  const a = await rig.connect()
  const b = await rig.connect()
  await a.call('attach', { tab: sh.id })
  await b.call('attach', { tab: sh.id })
  await b.call('detach', { tab: sh.id })
  await until(() => a.events.filter(e => e.ev === 'responder' && e.on).length === 2, 'a answers again')
  a.close()
  b.close()

  // claude: the queue can be cleared; a hook nobody sends (interrupted) still sets idle
  const cl = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'ask me' })
  await until(async () => (await rig.tab(ws.id, 'claude: ask me')).status === 'waiting', 'waiting')
  await rig.rpc('send', { target: cl.id, text: 'later', whenIdle: true })
  await rig.rpc('queueClear', { target: cl.id })
  assert.equal((await rig.tab(ws.id, 'claude: ask me')).queue, undefined)
  await rig.rpc('hook', { tab: cl.id, state: 'interrupted' })
  assert.equal((await rig.tab(ws.id, 'claude: ask me')).status, 'idle')

  // the queue edited: a reorder and an edit as one list, refused over a list it didn't start from; Stop and send stops a
  // slow turn (Esc) and types the first
  const sl = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'slow work' })
  await until(async () => (await rig.screen(sl.id)).includes('esc to interrupt'), 'a slow turn')
  await until(async () => (await rig.tab(ws.id, 'claude: slow work')).status === 'running', 'running')
  for (const text of ['one', 'two', 'three']) await rig.rpc('send', { target: sl.id, text, whenIdle: true })
  const qOf = async () => (await rig.tab(ws.id, 'claude: slow work')).queue
  await assert.rejects(rig.rpc('queueSet', { tab: sl.id, queue: ['x'], was: ['one'] }), /changed since you opened it/)
  await assert.rejects(rig.rpc('queueSet', { tab: sl.id, queue: 'x', was: [] }), /lists of messages/)
  assert.deepEqual((await rig.rpc('queueSet', { tab: sl.id, queue: ['three', 'one!', ' '], was: ['one', 'two', 'three'] })).queue, ['three', 'one!']) // a blank one goes
  assert.deepEqual(await qOf(), ['three', 'one!'])
  assert.equal((await rig.rpc('queueNow', { tab: sl.id })).queued, 1)
  await until(async () => (await rig.screen(sl.id)).includes('answer: three'), 'the first one typed after Esc')
  await until(async () => (await rig.screen(sl.id)).includes('answer: one!'), 'the next one at its turn\'s end')
  assert.equal(await qOf(), undefined)
  await assert.rejects(rig.rpc('queueNow', { tab: sl.id }), /nothing is queued/)
  assert.deepEqual((await rig.rpc('queueSet', { tab: sl.id, queue: [], was: [] })).queue, []) // nothing: a clear
  // asleep (or a restart's not started yet): it wakes it, and the first goes as it settles
  await until(async () => (await rig.tab(ws.id, 'claude: slow work')).status === 'idle', 'idle')
  assert.equal(await rig.rpc('tabSleep', { tab: sl.id }), true)
  await rig.rpc('queueSet', { tab: sl.id, queue: ['woke'], was: [] })
  assert.equal((await rig.rpc('queueNow', { tab: sl.id })).sent, true)
  await until(async () => (await rig.screen(sl.id)).includes('answer: woke'), 'typed once it woke', 15000)

  // #4: laki send's modes, each saying what it did: --steer joins the running turn (claude reads what's typed while it
  // works), --queue waits for its end (how many ahead), --interrupt stops it (Esc) and sends, ahead of the queue
  const md = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'slow modes' })
  await until(async () => (await rig.tab(ws.id, 'claude: slow modes')).status === 'running', 'a slow turn')
  await assert.rejects(rig.rpc('send', { target: md.id, text: 'x', mode: 'now' }), /mode: queue, soon, steer, interrupt/)
  assert.equal((await rig.cli('send', md.id, '--steer', 'mind the tests')).out, 'joined its running turn\n')
  assert.equal((await rig.cli('send', md.id, '--queue', 'after')).out, 'queued, next: sent when its turn ends\n')
  assert.equal((await rig.cli('send', md.id, '--when-idle', 'after that')).out, 'queued, 1 ahead: sent when its turn ends\n')
  assert.match((await rig.cli('send', md.id, '--steer', '--interrupt', 'x')).err, /one of --queue, --steer, --interrupt/)
  assert.equal((await rig.cli('send', md.id, '--interrupt', 'stop now')).out, 'interrupted its turn, then sent\n')
  await until(async () => (await rig.screen(md.id)).includes('answer: stop now'), 'typed after Esc')
  await until(async () => (await rig.screen(md.id)).includes('answer: after that'), 'the queue after it')
  assert.ok((await rig.screen(md.id)).indexOf('answer: stop now') < (await rig.screen(md.id)).indexOf('answer: after'))

  // Send all: every queued one typed into the running turn, together; the turn goes on (nothing stopped), the queue empty
  const sa = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'slow all' })
  await until(async () => (await rig.tab(ws.id, 'claude: slow all')).status === 'running', 'a slow turn')
  await assert.rejects(rig.rpc('queueSendAll', { tab: sa.id }), /nothing is queued/)
  for (const text of ['first of all', 'second of all']) await rig.rpc('send', { target: sa.id, text, whenIdle: true })
  assert.deepEqual(await rig.rpc('queueSendAll', { tab: sa.id }), { tab: sa.id, sent: 2 })
  await until(async () => (s => s.includes('first of all') && s.includes('second of all'))(await rig.screen(sa.id)), 'both typed into the turn')
  assert.equal((await rig.tab(ws.id, 'claude: slow all')).queue, undefined)
  assert.equal((await rig.tab(ws.id, 'claude: slow all')).status, 'running')
  await rig.rpc('send', { target: sa.id, text: 'held one', whenIdle: true })
  await rig.rpc('stopAll')
  await until(async () => (await rig.tab(ws.id, 'claude: slow all')).queueHeld === true, 'held by Stop all')
  await assert.rejects(rig.rpc('queueSendAll', { tab: sa.id }), /Resume queue sends it/)
  await rig.rpc('send', { target: sa.id, text: '/compact', whenIdle: true }) // a command goes on its own, never inside words
  await assert.rejects(rig.rpc('queueSendAll', { tab: sa.id }), /a \/command or ! line is queued/)

  // codex reports only a turn's end: Enter starts one
  const cx = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex' })
  await until(async () => (await rig.screen(cx.id)).includes('fake codex'), 'codex up')
  await rig.rpc('input', { tab: cx.id, data: 'hi\r' })
  assert.equal((await rig.tab(ws.id, 'codex')).status, 'running')
  await until(async () => (await rig.tab(ws.id, 'codex')).last === 'answer: hi', 'its turn ended')

  // an agent that ends cleanly keeps its tab and last screen; Enter resumes its chat
  const chat = (await rig.tab(ws.id, 'claude: ask me')).resumeId
  await rig.rpc('input', { tab: cl.id, data: 'exit\r' })
  await until(async () => (await rig.tab(ws.id, 'claude: ask me')).status === 'exited', 'claude ended')
  assert.equal((await rig.tab(ws.id, 'claude: ask me')).code, 0)
  await until(async () => (await rig.screen(cl.id)).includes('press Enter to start it again'), 'its note')
  await rig.rpc('input', { tab: cl.id, data: '\r' })
  await until(async () => (await rig.tab(ws.id, 'claude: ask me')).status !== 'exited', 'claude again')
  await until(async () => (await rig.screen(cl.id)).includes(`--resume ${chat}`), 'resumed')

  // the folder is gone: no tab
  rmSync(ws.path, { recursive: true, force: true })
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id }), /is gone/)
  assert.equal((await rig.rpc('state')).tabs.filter((x: any) => x.workspace === ws.id).length, 7) // the send modes' and Send all's tabs too
})

test("laki send --to: the same text to each workspace's agent, a line each; one with no agent says why, exit 1", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const idle = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix login' })
  const busy = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow work', name: 'api cache' })
  const none = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'docs' })
  await until(async () => (await rig.screen((await rig.tab(idle.id)).id)).includes('fake claude'), 'claude up')
  await until(async () => (await rig.tab(busy.id)).status === 'running', 'a slow turn')
  const r = await rig.cli('send', '--to', `${idle.id}, ${busy.id},${none.id}`, 'rebase on main')
  assert.equal(r.code, 1)
  const lines = r.out.trim().split('\n')
  assert.equal(lines[0], `${idle.id}: sent`)
  assert.equal(lines[1], `${busy.id}: joined its running turn`)
  assert.match(lines[2], new RegExp(`^${none.id}: not sent: no tab \\(agent\\)`))
  await until(async () => (await rig.screen((await rig.tab(idle.id)).id)).includes('answer: rebase on main'), 'the idle one got it at once')
  assert.equal((await rig.tab(busy.id)).queue, undefined)
  await until(async () => (await rig.screen((await rig.tab(busy.id)).id)).includes('rebase on main'), 'the busy one in its turn')
  assert.match((await rig.cli('send', '--to', ',', 'x')).err, /usage: laki send --to/)
  const json = JSON.parse((await rig.cli('send', '--json', '--to', idle.id, 'again')).out)
  assert.deepEqual(json.map((x: { to: string; sent?: boolean }) => [x.to, x.sent]), [[idle.id, true]])
})

test('claude StopFailure on a usage limit: ◷ until it resets; a time gone by is tomorrow\'s', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x.resumeId && x
  }, 'claude up')
  const c = await rig.connect()
  const ago = new Date(Date.now() - 3600e3) // an hour ago, in UTC
  const at = `${ago.getUTCHours() % 12 || 12}:${String(ago.getUTCMinutes()).padStart(2, '0')}${ago.getUTCHours() < 12 ? 'am' : 'pm'}`
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: { error: 'rate_limit', last_assistant_message: `You've hit your limit · resets ${at} (UTC)` } })
  const limit = (await rig.tab(ws.id)).limit
  const hours = (limit - Date.now()) / 3600e3
  assert.ok(hours > 22.9 && hours < 23.1, `resets in 23h, got ${hours}`)
  await until(() => c.events.some(e => e.ev === 'turn' && e.kind === 'limit' && e.tab === tab.id), 'limit event')
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  assert.equal((await rig.tab(ws.id)).limit, undefined)
  c.close()
})

test('claude PreCompact: the tab says compacting (and runs) until its next hook', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x.resumeId && x.status === 'idle' && x
  }, 'claude up')
  const hooks = JSON.parse(readFileSync(join(rig.data, 'claude-settings.json'), 'utf8')).hooks
  assert.match(hooks.PreCompact[0].hooks[0].command, / hook compacting$/)
  await rig.rpc('hook', { tab: tab.id, state: 'compacting', payload: { hook_event_name: 'PreCompact', trigger: 'auto' } })
  const x = await rig.tab(ws.id)
  assert.equal(x.status, 'running')
  assert.equal(x.compacting, true)
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { hook_event_name: 'SessionStart', source: 'compact', session_id: tab.resumeId } })
  assert.equal((await rig.tab(ws.id)).compacting, undefined) // done: back to working
  await rig.rpc('hook', { tab: tab.id, state: 'compacting' })
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  assert.equal((await rig.tab(ws.id)).compacting, undefined)
})

test('apps and open in: Finder, an app, a file, the editor; errors', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.ok((await rig.rpc('apps')).some((a: any) => a.id === 'finder' && a.name === 'Finder'))
  await rig.rpc('openIn', { project: p.id, app: 'finder' })
  await rig.rpc('openIn', { ws: ws.id, app: 'zed', file: 'README.md' })
  await rig.rpc('openIn', { ws: ws.id, app: 'antigravity' })
  await rig.rpc('openIn', { ws: ws.id, app: 'editor' }) // Cursor, unless Settings say otherwise
  // a file: its default app, a browser, revealed in Finder, its folder in a terminal
  for (const app of ['default', 'safari', 'finder', 'terminal']) await rig.rpc('openIn', { ws: ws.id, app, file: 'README.md' })
  mkdirSync(join(ws.path, 'docs'))
  await rig.rpc('openIn', { ws: ws.id, app: 'terminal', file: 'docs' }) // a folder: itself
  const opened = readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('open '))
  const readme = join(ws.path, 'README.md')
  assert.deepEqual(opened, [`open ${p.path}`, `open -a Zed ${readme}`, `open -a Antigravity ${ws.path}`, `open -a ${CURSOR_APP} ${ws.path}`, `open ${readme}`, `open -a Safari ${readme}`, `open -R ${readme}`, `open -a Terminal ${ws.path}`, `open -a Terminal ${join(ws.path, 'docs')}`])
  // L11: a file that would run, by default: shown in Finder, not opened
  writeFileSync(join(ws.path, 'go.command'), 'echo hi')
  writeFileSync(join(ws.path, 'build'), '#!/bin/sh\necho hi', { mode: 0o755 })
  writeFileSync(join(ws.path, 'run.fileloc'), '<plist/>') // opens its target: a script there would run
  for (const f of ['go.command', 'build', 'run.fileloc']) await rig.rpc('openIn', { ws: ws.id, app: 'default', file: f })
  assert.deepEqual(readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('open ')).slice(-3), [`open -R ${join(ws.path, 'go.command')}`, `open -R ${join(ws.path, 'build')}`, `open -R ${join(ws.path, 'run.fileloc')}`])
  await assert.rejects(rig.rpc('openIn', { ws: ws.id, app: 'zed', file: 'gone.txt' }), /The file \S+gone\.txt does not exist\./)
  await assert.rejects(rig.rpc('openIn', { ws: ws.id, app: 'emacs' }), /no app emacs/)
  // a project's own editor (Open in's pick for its folder) over Settings': its workspaces' and the project's folder
  await rig.rpc('settingsSet', { editors: { [p.id]: 'xcode' } })
  await rig.rpc('openIn', { ws: ws.id, app: 'editor' })
  await rig.rpc('openIn', { project: p.id, app: 'editor' })
  assert.deepEqual(readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('open ')).slice(-2), [`open -a Xcode ${ws.path}`, `open -a Xcode ${p.path}`])
  await rig.rpc('settingsSet', { editor: 'custom', editors: {} })
  await assert.rejects(rig.rpc('openIn', { ws: ws.id, app: 'editor' }), /set the editor command in Settings/)
})

test('files: a plain folder\'s (no dependencies), git\'s renamed, deleted and added; not a file', async t => {
  const rig = await world(t)
  const plain = join(rig.home, 'notes')
  mkdirSync(join(plain, 'node_modules/x'), { recursive: true })
  mkdirSync(join(plain, 'docs'))
  writeFileSync(join(plain, 'a.md'), 'a')
  writeFileSync(join(plain, 'docs/b.md'), 'b')
  writeFileSync(join(plain, 'node_modules/x/i.js'), '')
  const np = await rig.rpc('projectAdd', { path: plain })
  const nw = await rig.rpc('wsNew', { project: np.id, preset: 'none' })
  const f = await rig.rpc('files', { ws: nw.id })
  assert.deepEqual({ ...f, files: f.files.sort() }, { files: ['a.md', 'docs/b.md'], changed: {}, cut: false })
  await assert.rejects(rig.rpc('fileRead', { ws: nw.id, path: 'docs' }), /docs isn't a file/)
  // @a.md#10-25: a file's line count, of a workspace's or a project's; none for a folder, a binary, outside or not there
  writeFileSync(join(nw.path, 'five.txt'), '1\n2\n3\n4\n5')
  writeFileSync(join(nw.path, 'two.txt'), '1\n2\n')
  writeFileSync(join(nw.path, 'bin.dat'), 'a\0b\n')
  writeFileSync(join(nw.path, 'none.txt'), '')
  const count = async (path: string, o: object = { ws: nw.id }) => (await rig.rpc('files', { ...o, lines: path })).lines
  assert.deepEqual([await count('five.txt'), await count('two.txt'), await count('none.txt'), await count('bin.dat'), await count('docs'), await count('../../x'), await count('nope.md')], [5, 2, 0, undefined, undefined, undefined, undefined])
  writeFileSync(join(plain, 'three.txt'), '1\n2\n3\n')
  assert.equal(await count('three.txt', { project: np.id }), 3)

  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env })
  writeFileSync(join(ws.path, 'gone.txt'), 'old\n')
  writeFileSync(join(ws.path, 'added.txt'), 'new\n')
  git('add', 'gone.txt')
  git('commit', '-qm', 'gone')
  git('mv', 'README.md', 'README2.md')
  git('rm', '-q', 'gone.txt')
  git('add', 'added.txt')
  assert.deepEqual((await rig.rpc('files', { ws: ws.id })).changed, { 'README2.md': 'R', 'gone.txt': 'D', 'added.txt': 'A' })

  // Show ignored files: what git ignores, a wholly ignored folder as one entry, its entries a level at a time
  writeFileSync(join(ws.path, '.gitignore'), '.env\nbuild/\n')
  writeFileSync(join(ws.path, '.env'), 'X=1\n')
  mkdirSync(join(ws.path, 'build/sub'), { recursive: true })
  writeFileSync(join(ws.path, 'build/out.js'), '')
  symlinkSync('sub', join(ws.path, 'build/link')) // a link to a folder (pnpm's node_modules) is a folder
  assert.equal((await rig.rpc('files', { ws: ws.id })).ignored, undefined, 'not asked: none')
  const ig = await rig.rpc('files', { ws: ws.id, ignored: true })
  assert.deepEqual(ig.ignored.sort(), ['.env', 'build/'])
  assert.ok(!ig.files.includes('.env'))
  assert.deepEqual((await rig.rpc('files', { ws: ws.id, under: 'build' })).files.sort(), ['build/link/', 'build/out.js', 'build/sub/'])
  await assert.rejects(rig.rpc('files', { ws: ws.id, under: '../..' }), /not a path inside the workspace/)
})

test('images: the kind kept, empty ones refused, month-old ones cleaned up', async t => {
  const rig = await world(t)
  const images = join(rig.data, 'images')
  mkdirSync(images)
  writeFileSync(join(images, `${Date.now() - 31 * 86400e3}-old.png`), 'x')
  const path = await rig.rpc('imageSave', { data: Buffer.from('jpeg!').toString('base64'), ext: 'jpg' })
  assert.match(path, /\.jpg$/)
  assert.deepEqual(readdirSync(images), ['_global']) // the old one went; a new one with no workspace: _global (core's keepIn)
  assert.equal(dirname(path), join(images, '_global'))
  await assert.rejects(rig.rpc('imageSave', { data: '' }), /an image up to 20 MB/)
  // a workspace whose id starts with a number (its name's slug) is a folder, never taken for a dated one
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, name: '1234567890-fix' })
  assert.match(ws.id, /^1234567890-/)
  const its = await rig.rpc('imageSave', { data: Buffer.from('png!').toString('base64'), ws: ws.id })
  assert.equal(dirname(its), join(images, ws.id))
  await rig.rpc('imageSave', { data: Buffer.from('png!').toString('base64') }) // tidies
  assert.ok(existsSync(its), 'kept')
})

test('files: any kind, its name kept (its last part, readable, never out of its folder), 25 MB at most, old ones cleaned up', async t => {
  const rig = await world(t)
  const files = join(rig.data, 'files')
  const old = join(files, `${Date.now() - 31 * 86400e3}-old`)
  mkdirSync(old, { recursive: true })
  writeFileSync(join(old, 'a.pdf'), 'x')
  const b64 = (s: string) => Buffer.from(s).toString('base64')
  const path = await rig.rpc('fileSave', { name: 'Q3 report.pdf', data: b64('pdf!') })
  assert.equal(path, join(files, '_global', basename(dirname(path)), 'Q3 report.pdf')) // no workspace: _global (core's keepIn)
  assert.equal(readFileSync(path, 'utf8'), 'pdf!')
  assert.equal(statSync(path).mode & 0o777, 0o600)
  assert.equal(statSync(dirname(path)).mode & 0o777, 0o700)
  assert.deepEqual(readdirSync(files), ['_global']) // the month-old one went
  const named = async (name: unknown) => {
    const p = await rig.rpc('fileSave', { name, data: '' })
    assert.equal(dirname(dirname(p)), join(files, '_global'))
    return basename(p)
  }
  assert.equal(await named('../../state.json'), 'state.json')
  assert.equal(await named('a/b\\c.txt'), 'c.txt')
  for (const n of ['..', '.', '', ' ', undefined]) assert.equal(await named(n), 'file')
  assert.equal(await named('bad\x00\x1b[31m\u202ename\n.sh'), 'bad[31mname.sh')
  for (const n of [`${'x'.repeat(300)}.txt`, `${'日本'.repeat(100)}.md`]) {
    const cut = await named(n)
    assert.ok(Buffer.byteLength(cut) <= 200 && cut.endsWith(extname(n)) && n.startsWith(cut.slice(0, 20)), cut)
  }
  await assert.rejects(rig.rpc('fileSave', { name: 'x' }), /a file up to 25 MB/)
  // the app's go over the socket: 25 MB, in base64, fits
  const c = await rig.connect()
  assert.equal(statSync(await c.call('fileSave', { name: 'big.bin', data: Buffer.alloc(25 << 20).toString('base64') })).size, 25 << 20)
  await assert.rejects(c.call('fileSave', { name: 'big.bin', data: Buffer.alloc((25 << 20) + 1).toString('base64') }), /a file up to 25 MB/)
  c.close()
  // a folder's 200 MB (a sparse file here): no room until old ones go
  const full = join(files, '_global', `${Date.now()}-full`)
  mkdirSync(full)
  writeFileSync(join(full, 'huge.bin'), '')
  truncateSync(join(full, 'huge.bin'), 200 << 20)
  await assert.rejects(rig.rpc('fileSave', { name: 'one.txt', data: b64('x') }), /no room: pasted files of no workspace keep 200 MB at most/)
  rmSync(full, { recursive: true })
  await rig.rpc('fileSave', { name: 'one.txt', data: b64('x') })
})

test("daemon start: its starter's GIT_DIR, FORCE_COLOR and npm_* are left out (STARTER_ENV): a workspace's git is its own, a tab gets neither, doctor names them", async t => {
  const rig = await fresh(t)
  const other = join(rig.home, 'other')
  execFileSync('git', ['init', '-q', '-b', 'main', other], { env: rig.env })
  writeFileSync(join(other, 'other.txt'), 'x\n')
  execFileSync('git', ['add', '-A'], { cwd: other, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'other'], { cwd: other, env: rig.env })
  // started from inside another repo's git hook, by npm run, from node --test on a terminal
  await rig.stop()
  const starter = { GIT_DIR: join(other, '.git'), GIT_INDEX_FILE: join(other, '.git', 'index'), FORCE_COLOR: '1', npm_lifecycle_event: 'test', INIT_CWD: other }
  Object.assign(rig.env, starter)
  await rig.start()
  for (const k of Object.keys(starter)) delete rig.env[k]
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine' })
  writeFileSync(join(ws.path, 'mine.txt'), 'y\n')
  const d = await rig.rpc('diff', { ws: ws.id })
  assert.deepEqual(d.files.map((f: any) => f.path), ['mine.txt'], "its own repo's diff")
  assert.doesNotMatch(execFileSync('git', ['worktree', 'list'], { cwd: other, env: rig.env, encoding: 'utf8' }), /mine/, "no worktree in the other repo")
  const tab = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const out = join(rig.home, 'tab-env')
  await until(async () => (await rig.rpc('screen', { target: `${ws.id}/${tab}` })).includes('$'), 'its prompt')
  await rig.rpc('input', { tab, data: `env > ${out}.tmp; mv ${out}.tmp ${out}\r` })
  const env = (await until(() => existsSync(out) && readFileSync(out, 'utf8'), 'its env', 20000)) as string
  for (const k of Object.keys(starter)) assert.doesNotMatch(env, new RegExp(`^${k}=`, 'm'), k)
  assert.match(env, /^HOME=/m, 'the rest as it was')
  // what Laki gives a tab is what leaveTab takes back, or npm test and the demo in a Laki tab see a new one
  const given = [...env.matchAll(/^(LAKI_\w+)=/gm)].map(m => m[1]).filter(k => !(k in rig.env))
  assert.ok(given.includes('LAKI_TAB'))
  assert.deepEqual(given.filter(k => !TAB_ENV.test(k)), [], 'add it to shared/env.ts TAB_ENV')
  const named = (await rig.rpc('doctor')).starterEnv as string[]
  for (const k of Object.keys(starter)) assert.ok(named.includes(k), `doctor names ${k}`)
  assert.ok(!named.includes('HOME') && !named.includes('PATH'), 'names it left out only')
})

test('daemon start: four at once over a stale lock: exactly one takes it and stays, the others say so and end', async t => {
  const rig = await fresh(t)
  await rig.stop()
  const lock = join(rig.data, 'daemon.lock')
  writeFileSync(lock, String(spawnSync('true').pid)) // that process is gone
  const [bin, ...args] = daemonCmd()
  const kids = Array.from({ length: 4 }, () => spawn(bin, args, { env: rig.env, stdio: ['ignore', 'pipe', 'pipe'] }))
  t.after(() => kids.forEach(k => k.exitCode === null && k.kill('SIGKILL')))
  const said = kids.map(k => {
    let out = ''
    k.stdout!.on('data', d => (out += d))
    return () => out
  })
  await until(() => kids.filter(k => k.exitCode !== null).length === 3, 'three of them ended', 30000)
  const live = kids.filter(k => k.exitCode === null)
  assert.equal(live.length, 1, 'one daemon')
  assert.deepEqual(kids.filter(k => k.exitCode !== null).map(k => k.exitCode), [0, 0, 0])
  for (const [i, k] of kids.entries()) if (k !== live[0]) assert.match(said[i](), /laki daemon already running/)
  await until(() => existsSync(join(rig.data, 'daemon.json')), 'it listens')
  assert.equal(readFileSync(lock, 'utf8'), String(live[0].pid))
  assert.deepEqual(readdirSync(rig.data).filter(f => f.startsWith('daemon.lock.')), [], 'no file of the lock left')
  live[0].kill('SIGTERM')
  await until(() => live[0].exitCode !== null || live[0].signalCode !== null, 'it ended')
})

// a lock whose pid is gone, while daemon.json's port still answers /rpc's ping: a live daemon, not taken over; a
// starter's mutex left behind (it died while replacing a lock) is taken once it's old
test('daemon start: a dead pid in the lock but daemon.json still answering: refused; an old mutex folder is taken', async t => {
  const rig = await fresh(t)
  const lock = join(rig.data, 'daemon.lock')
  writeFileSync(lock, String(spawnSync('true').pid)) // the lock says a gone process, the daemon still runs
  const [bin, ...args] = daemonCmd()
  const run = () => {
    const k = spawn(bin, args, { env: rig.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    k.stdout!.on('data', d => (out += d))
    return new Promise<{ code: number | null; out: string }>(r => k.once('exit', code => r({ code, out })))
  }
  const second = await run()
  assert.equal(second.code, 0)
  assert.match(second.out, /laki daemon already running/)
  assert.equal(await rig.rpc('ping'), 'pong', 'the first goes on')
  await rig.stop()
  writeFileSync(lock, String(spawnSync('true').pid))
  mkdirSync(`${lock}.d`)
  utimesSync(`${lock}.d`, new Date(Date.now() - 60e3), new Date(Date.now() - 60e3)) // a starter that died in there
  await rig.start()
  assert.equal(readFileSync(lock, 'utf8'), String(rig.info().pid))
  assert.ok(!existsSync(`${lock}.d`))
})

test('daemon start: a stale lock is taken over; from the app, the login shell\'s PATH; a dev origin when configured', async t => {
  const rig = await fresh(t)
  await rig.stop()
  writeFileSync(join(rig.data, 'daemon.lock'), String(spawnSync('true').pid)) // that process is gone
  // a login shell whose profile adds /login/bin (only the PATH probe sees it: tabs show what the daemon took)
  const sh = join(rig.home, 'login-sh')
  writeFileSync(sh, `#!/bin/sh\ncase "$2" in *__LAKI__*) PATH="$PATH:/login/bin" ;; esac\nexec '${rig.env.SHELL}' "$@"\n`, { mode: 0o755 })
  Object.assign(rig.env, { SHELL: sh, LAKI_FROM_APP: '1', LAKI_DEV_ORIGIN: 'http://127.0.0.1:5199,https://evil.example' })
  await rig.start()
  assert.equal(readFileSync(join(rig.data, 'daemon.lock'), 'utf8'), String(rig.info().pid))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const tab = await rig.rpc('tabNew', { ws: ws.id, cmd: 'case ":$PATH:" in *:/login/bin:*) echo login-path: yes ;; *) echo login-path: no ;; esac; exec cat' })
  await until(async () => /login-path: \w+/.test(await rig.screen(tab.id)), 'the PATH checked')
  assert.match(await rig.screen(tab.id), /login-path: yes/)
  const c = await connect(rig, 'http://127.0.0.1:5199')
  assert.equal(await c.call('ping'), 'pong')
  c.close()
  await assert.rejects(connect(rig, 'http://localhost:5199'))
  await assert.rejects(connect(rig, 'https://evil.example')) // only this Mac's: a site in the env isn't let in
})

test('the view goes out only when it changed: tool calls that keep a tab running send none', async t => {
  const rig = await fresh(t) // counts view sends: a shared daemon's scans from earlier tests send some
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.tab(ws.id)).resumeId, 'its SessionStart') // its own hook, else it goes out below
  const app = await connect(rig)
  t.after(() => app.close())
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PreToolUse' } })
  await until(() => app.events.some((m: any) => m.ev === 'state' && m.view.tabs.find((x: any) => x.id === tab.id)?.status === 'running' && m.view.workspaces[0].pr), 'running, its PR scanned')
  // a window's first view comes once the daemon knows whose it is (S3), and the change after it goes out to all,
  // the same or not (core's hello): have that one out before counting
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse' } })
  await sleep(300) // anything else under way goes out
  app.events.splice(0)
  for (const h of ['PostToolUse', 'PreToolUse', 'PostToolUse']) await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: h } })
  await sleep(200)
  assert.equal(app.events.filter((m: any) => m.ev === 'state').length, 0)
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { last_assistant_message: 'done' } })
  await until(() => app.events.some((m: any) => m.ev === 'state' && m.view.tabs.find((x: any) => x.id === tab.id)?.status === 'idle'), 'idle goes out')
})

test("Laki AI's timers: checked here, done by the app's window, its answer back", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await assert.rejects(rig.rpc('timer', { act: 'nap' }), /one of timer, remind/)
  await assert.rejects(rig.rpc('timer', { act: 'timer' }), /for how long/)
  await assert.rejects(rig.rpc('timer', { act: 'remind', minutes: 5, ws: 'nope' }), /nope/)
  await assert.rejects(rig.rpc('timer', { act: 'send', minutes: 5, tab: 'nope', text: 'hi' }), /an agent tab's id/)
  await assert.rejects(rig.rpc('timer', { act: 'timer', minutes: 5 }), /open the app/)
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const got: any[] = []
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'timer') (got.push(m), app.call('browseDone', m.act === 'stop' ? { id: m.req, ok: false, error: `no timer or stopwatch ${m.which}` } : { id: m.req, ok: true, result: { id: 'x1' } }))
  }, 20)
  t.after(() => clearInterval(relay))
  await until(async () => (await rig.rpc('timer', { act: 'remind', minutes: 0.5, ws: ws.id, note: ' stand up ' }).catch(() => null))?.id === 'x1', 'the app answers')
  assert.deepEqual([got.at(-1).act, got.at(-1).ms, got.at(-1).ws, got.at(-1).note], ['remind', 30000, ws.id, 'stand up'])
  await assert.rejects(rig.rpc('timer', { act: 'stop', id: 'zz' }), /no timer or stopwatch zz/)
})

test('an image as it was where the changes start (Changes before and after), and as it is now', async t => {
  const rig = await world(t)
  const png = (n: number) => Buffer.from([0x89, 0x50, 0x4e, 0x47, n])
  writeFileSync(join(rig.repo, 'logo.png'), png(1))
  writeFileSync(join(rig.repo, 'notes.txt'), 'x\n')
  execFileSync('git', ['add', '-A'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'logo'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'logo.png'), png(2))
  execFileSync('git', ['commit', '-qam', 'new logo'], { cwd: ws.path, env: rig.env }) // committed: still against the base
  writeFileSync(join(ws.path, 'added.png'), png(3))
  const read = (path: string, base?: boolean) => rig.rpc('fileRead', { ws: ws.id, path, base })
  assert.deepEqual(await read('logo.png', true), { size: 5, image: `data:image/png;base64,${png(1).toString('base64')}` })
  assert.deepEqual(await read('logo.png'), { size: 5, image: `data:image/png;base64,${png(2).toString('base64')}` })
  await assert.rejects(read('added.png', true), /not in main/)
  await assert.rejects(read('notes.txt', true), /isn't an image/)
  await assert.rejects(read('../x.png', true), /not a path inside/)
})

test("a caller's clock (now) moves the ticks only in a test's daemon: elsewhere a date years ahead tidies nothing", async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_CLOCK: '0' } }) // a daemon that takes no caller's clock, as every other does
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const dir: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage folder')
  writeFileSync(join(dir, 'keep.md'), 'mine')
  await rig.rpc('settingsSet', { storageDays: 30 })
  const far = Date.now() + 10 * 365 * 86400000
  assert.equal(await rig.rpc('storageTidy', { now: far }), 0)
  assert.ok(existsSync(join(dir, 'keep.md')))
})

test("an extension's https picture comes through the daemon's /img, behind its own key: never the app window's fetch (L7)", async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_DNS: JSON.stringify({ 'pics.example': '127.0.0.1', 'v6.example': '::1' }) } })
  const { port } = rig.info()
  const v = await rig.rpc('state')
  assert.match(v.imgKey, /\w{16,}/)
  const img = (k: string, u: string) => fetch(`http://127.0.0.1:${port}/img?k=${k}&u=${encodeURIComponent(u)}`)
  assert.equal((await img('nope', 'https://example.com/a.png')).status, 401)
  assert.equal((await img(v.imgKey, 'http://example.com/a.png')).status, 400) // https only
  assert.equal((await img(v.imgKey, 'file:///etc/passwd')).status, 400)
  for (const u of ['https://127.0.0.1:1/a.png', 'https://localhost/a.png', 'https://192.168.1.1/a.png', 'https://[::1]/a.png']) assert.equal((await img(v.imgKey, u)).status, 400, u) // never this Mac's or the LAN's
  // nor a name that resolves to one (the rig's resolver: LAKI_TEST_DNS), refused before any connection
  const hit = createServer((_q, r) => (hits++, r.end()))
  let hits = 0
  await new Promise<void>(ok => hit.listen(0, '127.0.0.1', ok))
  t.after(() => hit.close())
  for (const name of ['pics.example', 'v6.example']) assert.equal((await img(v.imgKey, `https://${name}:${(hit.address() as AddressInfo).port}/a.png`)).status, 400, name)
  assert.equal(hits, 0, 'nothing reached this Mac')
})

test("#5: a project's badge: its repo's logo as a picture (or none), letters of yours", async t => {
  const rig = await world(t)
  writeFileSync(join(rig.repo, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const view = async () => (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id)
  assert.match((await view()).picture, /^data:image\/svg\+xml;base64,/)
  await rig.rpc('projectSet', { id: p.id, picture: false, letters: 'sh' })
  assert.equal((await view()).picture, false)
  assert.equal((await view()).letters, 'SH')
  await assert.rejects(rig.rpc('projectSet', { id: p.id, letters: 'abc' }), /one or two letters or digits/)
  await rig.rpc('projectSet', { id: p.id, letters: 'жк' })
  assert.equal((await view()).letters, 'ЖК', 'letters of any script')
  await rig.rpc('projectSet', { id: p.id, picture: true, letters: '' })
  assert.match((await view()).picture, /^data:image/)
  assert.equal((await view()).letters, undefined)

  // a new Rails app's public/icon.svg (a plain red circle in every one) is a stand-in: its favicon instead, else none
  const rails = join(rig.home, 'rails-app')
  mkdirSync(join(rails, 'public'), { recursive: true })
  writeFileSync(join(rails, 'public/icon.svg'), '<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">\n  <circle cx="256" cy="256" r="256" fill="red"/>\n</svg>\n')
  writeFileSync(join(rails, 'public/favicon-32x32.png'), 'png')
  execFileSync('git', ['init', '-q'], { cwd: rails })
  const r = await rig.rpc('projectAdd', { path: rails })
  const pic = (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === r.id).picture
  assert.equal(pic, `data:image/png;base64,${Buffer.from('png').toString('base64')}`)

  // a plain folder's favicon.ico too; added before its git init, adding it again makes it a repo
  const plain = join(rig.home, 'plain')
  mkdirSync(join(plain, 'public'), { recursive: true })
  writeFileSync(join(plain, 'public/favicon.ico'), 'ico')
  const f = await rig.rpc('projectAdd', { path: plain })
  const of = async () => (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === f.id)
  assert.equal((await of()).git, false)
  assert.equal((await of()).picture, `data:image/x-icon;base64,${Buffer.from('ico').toString('base64')}`)
  execFileSync('git', ['init', '-q'], { cwd: plain })
  assert.equal((await rig.rpc('projectAdd', { path: plain })).id, f.id)
  assert.equal((await of()).git, true)
})

test("fileSearch: the text of a workspace's files by git grep, untracked too, ignored out; case, whole word, regex; capped", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'server.ts'), 'const port = Number(process.env.PORT)\nconst PORTS = [1]\nreport()\n')
  writeFileSync(join(ws.path, '.gitignore'), 'out/\n')
  mkdirSync(join(ws.path, 'out'))
  writeFileSync(join(ws.path, 'out/built.js'), 'port\n')
  const find = (q: string, o: object = {}) => rig.rpc('fileSearch', { ws: ws.id, q, ...o })
  const r = await find('port')
  assert.ok(r.files.some((f: { path: string }) => f.path === 'server.ts'), JSON.stringify(r))
  assert.deepEqual(r.files.find((f: { path: string }) => f.path === 'server.ts').hits.map((h: { line: number }) => h.line), [1, 2, 3])
  assert.ok(!r.files.some((f: { path: string }) => f.path.startsWith('out/')), 'what git ignores is out')
  assert.deepEqual((await find('port', { case: true })).files.find((f: { path: string }) => f.path === 'server.ts').hits.map((h: { line: number }) => h.line), [1, 3])
  assert.deepEqual((await find('port', { word: true })).files.find((f: { path: string }) => f.path === 'server.ts').hits.map((h: { line: number }) => h.line), [1])
  assert.deepEqual((await find('P[O]RTS?', { regex: true, case: true })).files.find((f: { path: string }) => f.path === 'server.ts').hits.map((h: { line: number }) => h.line), [1, 2])
  assert.equal((await find('(port', {})).total, 0, 'as text, no regex')
  await assert.rejects(find('(port', { regex: true }), /not a regex|git grep failed/)
  assert.deepEqual(await find('nothing-like-this'), { files: [], total: 0, cut: false })
  writeFileSync(join(ws.path, 'many.txt'), 'x\n'.repeat(700))
  // a plain folder: grep -r, node_modules out
  const plain = join(rig.home, 'plain-search')
  mkdirSync(join(plain, 'node_modules/dep'), { recursive: true })
  writeFileSync(join(plain, 'a.md'), 'hello port\n')
  writeFileSync(join(plain, 'node_modules/dep/i.js'), 'port\n')
  const pf = await rig.rpc('projectAdd', { path: plain })
  const local = (await rig.rpc('state')).workspaces.find((w: { project: string; kind: string }) => w.project === pf.id && w.kind === 'local') ?? (await rig.rpc('wsNew', { project: pf.id, preset: 'none' }))
  assert.deepEqual(await rig.rpc('fileSearch', { ws: local.id, q: 'port' }), { files: [{ path: 'a.md', hits: [{ line: 1, text: 'hello port' }] }], total: 1, cut: false })
  const many = await find('x', { case: true, word: true })
  assert.equal(many.total, 700)
  assert.equal(many.cut, true)
  assert.equal(many.files.reduce((n: number, f: { hits: unknown[] }) => n + f.hits.length, 0), 500)
})

test('fileSearchAll: every workspace of the project, its matches under it; a file that differs from its base says so', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'alpha' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'beta' })
  writeFileSync(join(a.path, 'cart.ts'), 'export const zebraTotal = 1\n')
  writeFileSync(join(b.path, 'notes.md'), 'zebraTotal here\nand zebraTotal again\n')
  const r = await rig.rpc('fileSearchAll', { project: p.id, q: 'zebraTotal' })
  const by = Object.fromEntries(r.groups.map((g: { ws: string }) => [g.ws, g]))
  assert.deepEqual(Object.keys(by).sort(), [a.id, b.id].sort(), JSON.stringify(r))
  assert.equal(by[a.id].total, 1)
  assert.equal(by[b.id].total, 2)
  assert.deepEqual(by[b.id].files.map((f: { path: string; hits: { line: number }[] }) => [f.path, f.hits.map(h => h.line)]), [['notes.md', [1, 2]]])
  assert.equal(by[a.id].files[0].changed, true, 'new in this workspace: it differs from its base')
  assert.deepEqual(r.skipped, [])
  assert.equal(r.cut, false)
  // a file both have from the base, untouched: found in each, not changed
  const both = await rig.rpc('fileSearchAll', { project: p.id, q: 'README', case: false })
  for (const g of both.groups) for (const f of g.files) if (!['cart.ts', 'notes.md'].includes(f.path)) assert.equal(f.changed, undefined, f.path)
  // what landed on the base since a workspace branched isn't its change (its merge base, as the Changes view)
  writeFileSync(join(rig.repo, 'README.md'), 'hello\nlanded on main\n')
  execFileSync('git', ['commit', '-qam', 'on main'], { cwd: rig.repo, env: rig.env })
  const landed = await rig.rpc('fileSearchAll', { project: p.id, q: 'hello' })
  const readme = landed.groups.find((g: { ws: string }) => g.ws === a.id)?.files.find((f: { path: string }) => f.path === 'README.md')
  assert.ok(readme, JSON.stringify(landed))
  assert.equal(readme.changed, undefined, 'README.md changed on main only')
  await assert.rejects(rig.rpc('fileSearchAll', { project: p.id, q: '(x', regex: true }), /not a regex|git grep failed/)
})
