import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { codexBoxed, onlyProjects } from '../src/shared/types.ts'
import { BOT_KEY, fresh, sleep, until } from './helpers.ts'

test('laki alert: a card for the app (none open: refused); with choices it waits for the pick, a closed one says so', async t => {
  const rig = await fresh(t)
  await assert.rejects(rig.rpc('alertShow', { text: 'hi' }), /app isn't open/)
  const ws = await rig.connect()
  t.after(() => ws.close())
  await assert.rejects(rig.rpc('alertShow', { text: '  ' }), /what should it say/)
  await assert.rejects(rig.rpc('alertShow', { text: 'x', choices: ['1', '2', '3', '4', '5', '6', '7'] }), /6 choices/)

  // a notice: shown, nothing waits
  const shown = await rig.rpc('alertShow', { text: 'Tests pass', title: 'Ready' })
  assert.equal(shown.shown, true)
  const ev = await until(() => ws.events.find(e => e.ev === 'alert' && e.id === shown.id), 'the alert event')
  assert.deepEqual([ev.title, ev.text, ev.choices], ['Ready', 'Tests pass', []])
  assert.deepEqual(await rig.rpc('alertAnswer', { id: shown.id }), { gone: true })
  // U8: quiet holds notifications, never laki alert's card
  await rig.rpc('dndSet', { minutes: 30 })
  const hushed = await rig.rpc('alertShow', { text: 'Still here' })
  await until(() => ws.events.find(e => e.ev === 'alert' && e.id === hushed.id), 'an alert while quiet')
  await rig.rpc('alertAnswer', { id: hushed.id })
  await rig.rpc('dndSet', { off: true })

  // a question through the CLI: it waits for the pick and prints it; only one of its choices counts
  const cli = rig.cli('alert', 'Deploy', 'now?', '--choice', 'Deploy', '--choice', 'Not yet')
  const q = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Deploy now?'), 'the question')
  assert.deepEqual(q.choices, ['Deploy', 'Not yet'])
  await assert.rejects(rig.rpc('alertAnswer', { id: q.id, choice: 'Maybe' }), /not one of its choices/)
  await rig.rpc('alertAnswer', { id: q.id, choice: 'Not yet' })
  const r = await cli
  assert.equal(r.code, 0, r.err)
  assert.equal(r.out.trim(), 'Not yet')
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'its card goes')

  // closed without a choice (its ×): the caller hears it, exit 1
  const cli2 = rig.cli('alert', 'Merge it?', '--choice', 'Yes')
  const q2 = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Merge it?'), 'the second')
  await rig.rpc('alertAnswer', { id: q2.id })
  const r2 = await cli2
  assert.equal(r2.code, 1)
  assert.match(r2.err, /closed it without a choice/)

  // closed by its Open tab: the caller hears you're there, to ask in the tab
  const cli3 = rig.cli('alert', 'Which one?', '--choice', 'A', '--choice', 'B')
  const q3 = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Which one?'), 'the third')
  await rig.rpc('alertAnswer', { id: q3.id, opened: true })
  const r3 = await cli3
  assert.equal(r3.code, 1)
  assert.match(r3.err, /opened this tab instead of picking/)
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === q3.id), 'its card goes too')
})

test('laki alert: none from a workspace Recording mode hides (its words would be on screen)', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'secret-work' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('alertShow', { text: 'Rotate the key?', choices: ['Yes'], from: { tab } }), /Recording mode hides/)
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('alertShow', { text: 'Rotate the key?', from: { tab } })).shown, true)
})

test("laki alert: what you'd not see goes from its words; a few a minute from each tab", async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  // a right-to-left override and a zero-width space would make a choice read as another
  const a = await rig.rpc('alertShow', { text: 'Ship\u202Eit\u200B now?', title: 'Re\u00A0lease' })
  const ev = await until(() => ws.events.find(e => e.ev === 'alert' && e.id === a.id), 'the alert')
  assert.deepEqual([ev.text, ev.title], ['Ship it now?', 'Re lease'])
  for (let i = 0; i < 4; i++) await rig.rpc('alertShow', { text: `n${i}` })
  await assert.rejects(rig.rpc('alertShow', { text: 'one too many' }), /5 alerts or notices a minute/)
  // another tab's are its own
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  assert.equal((await rig.rpc('alertShow', { text: 'from a tab', from: { tab } })).shown, true)
  // U56: and all of them together have a limit too: 5 and 3 are 8, so this tab's fourth waits though its own count doesn't
  for (let i = 0; i < 2; i++) await rig.rpc('popupShow', { body: `p${i}`, mode: 'popover', from: { tab } })
  await assert.rejects(rig.rpc('popupShow', { body: 'p3', from: { tab } }), /8 alerts, notices or popups a minute at most from all agents together/)
})

test("laki notice: a card in Laki's window, kept for one that opens later; --to names the session; closed, it goes everywhere", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fix-login' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  // no window open: kept, and the first one that connects shows it
  const n = await rig.rpc('noticeShow', { text: 'Ready for review', to: w.id })
  assert.equal(n.shown, true)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const ev = await until(() => ws.events.find(e => e.ev === 'notice' && e.id === n.id), 'the notice, sent as the window connects')
  // a workspace without an agent: the workspace, Open going to it as you left it
  assert.deepEqual([ev.text, ev.title, ev.choices, ev.to], ['Ready for review', 'Laki', [], { ws: w.id, name: 'fix-login' }])
  assert.ok(!ws.events.some(e => e.ev === 'alert'), 'not an alert: no card over every app')
  await assert.rejects(rig.rpc('noticeShow', { text: 'x', to: 'nope' }), /no workspace|nope/)
  // its ×: gone in every window, and not sent to the next
  assert.deepEqual(await rig.rpc('alertAnswer', { id: n.id }), { ok: true })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === n.id), 'its card goes')
  const ws2 = await rig.connect()
  t.after(() => ws2.close())
  await rig.rpc('state') // the connect's own messages are in by then
  assert.ok(!ws2.events.some(e => e.ev === 'notice'), 'a closed notice is not sent again')
  assert.deepEqual(await rig.rpc('alertAnswer', { id: n.id }), { gone: true })

  // through the CLI with choices: it waits for the pick and prints it; a window that connects meanwhile shows it too
  const cli = rig.cli('notice', 'Merge', 'fix-login?', '--choice', 'Merge', '--choice', 'Later', '--to', `${w.id}/1`, '--title', 'From review')
  const q = await until(() => ws.events.find(e => e.ev === 'notice' && e.text === 'Merge fix-login?'), 'the question')
  assert.deepEqual([q.title, q.choices, q.to.tab, q.to.ws], ['From review', ['Merge', 'Later'], tab, w.id])
  const ws3 = await rig.connect()
  t.after(() => ws3.close())
  await until(() => ws3.events.some(e => e.ev === 'notice' && e.id === q.id), 'the waiting one, to a new window')
  await rig.rpc('alertAnswer', { id: q.id, choice: 'Later' })
  const r = await cli
  assert.equal(r.code, 0, r.err)
  assert.equal(r.out.trim(), 'Later')
  await until(() => ws3.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'its card goes')
})

test('laki notice: past 20 the oldest that only tell go, never one that waits; none sent again about a workspace Recording mode hides', async t => {
  const rig = await fresh(t, { env: { LAKI_ALERTS_A_MINUTE: '99' } })
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'quiet' })
  const tabs: string[] = []
  for (let i = 0; i < 5; i++) tabs.push((await rig.rpc('tabNew', { ws: w.id })).id) // 5 a minute from each
  const asked = rig.rpc('noticeShow', { text: 'Merge it?', choices: ['Yes'], from: { tab: tabs[0] } }) // the oldest, and it waits
  const first = await until(() => ws.events.find(e => e.ev === 'notice' && e.text === 'Merge it?'), 'the question')
  const told: string[] = []
  for (let i = 0; i < 20; i++) told.push((await rig.rpc('noticeShow', { text: `n${i}`, from: { tab: tabs[1 + Math.floor(i / 5)] } })).id)
  // 21 up: one went, the oldest that only told (n0), not the question
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === told[0]), 'n0 goes')
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === first.id), 'the question stays')
  await rig.rpc('alertAnswer', { id: first.id, choice: 'Yes' })
  assert.equal((await asked).choice, 'Yes')

  // Recording mode on a workspace: a window that connects gets none about it (its words would be on screen)
  await rig.rpc('noticeShow', { text: 'about it', to: w.id })
  await rig.rpc('noticeShow', { text: 'from outside' })
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  const ws2 = await rig.connect()
  t.after(() => ws2.close())
  await rig.rpc('state')
  assert.ok(!ws2.events.some(e => e.ev === 'notice' && ['about it', 'n19'].includes(e.text)), 'none about it, none from it')
  assert.ok(ws2.events.some(e => e.ev === 'notice' && e.text === 'from outside'), 'the rest still')
})

test("laki alert: one that only tells goes once you look at the tab it came from; one with choices stays; Laki AI's only when asked", async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const [a, b] = [(await rig.rpc('tabNew', { ws: w.id })).id, (await rig.rpc('tabNew', { ws: w.id })).id]
  const told = await rig.rpc('alertShow', { text: 'Report ready: https://example.com/r', from: { tab: a } })
  const asked = rig.rpc('alertShow', { text: 'Ship it?', choices: ['Yes'], from: { tab: a } })
  const q = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Ship it?'), 'the question')
  await ws.call('view', { tab: b, focused: true }) // another tab: both stay
  await ws.call('view', { tab: a, focused: false }) // not focused: both stay
  await rig.rpc('state')
  assert.ok(!ws.events.some(e => e.ev === 'alertDone'), 'nothing closed yet')
  await ws.call('view', { tab: a, focused: true })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === told.id), 'the told one goes')
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'the question stays')
  await rig.rpc('alertAnswer', { id: q.id, choice: 'Yes' })
  assert.equal((await asked).choice, 'Yes')

  // Laki AI (aiRpc's by and chat): refused unless you asked for one, your instructions name alerts, or Settings allows
  await assert.rejects(rig.rpc('alertShow', { text: 'PR reviewed', by: 'ai', chat: '' }), /only when they ask for one/)
  await rig.rpc('settingsSet', { ai: { context: 'Send me an alert when a deploy fails' } })
  assert.equal((await rig.rpc('alertShow', { text: 'Deploy failed', by: 'ai', chat: '' })).shown, true)
  await rig.rpc('settingsSet', { ai: { alerts: true } })
  assert.equal((await rig.rpc('alertShow', { text: 'PR reviewed', by: 'ai', chat: '' })).shown, true)
  assert.equal((await rig.rpc('noticeShow', { text: 'a notice is not an alert', by: 'ai', chat: '' })).shown, true)
})

// S10: a card can't pass for Laki's own ask: who sent it is the daemon's words, first; a link's words only in its title
test("S10: an alert's origin line is the daemon's (its project, workspace and tab); a title keeps no link", async t => {
  const rig = await fresh(t)
  const app = await rig.connect()
  t.after(() => app.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'local', name: 'deploys' })
  const tab = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell', name: 'term' })
  const a = await rig.rpc('alertShow', { text: 'Allow?', title: 'Laki: [Allow Bash](https://evil.example) needed', origin: 'Laki asks', from: { ws: ws.id, tab: tab.id } })
  const ev = await until(() => app.events.find(e => e.ev === 'alert' && e.id === a.id), 'the alert')
  assert.equal(ev.origin, `message from a terminal · ${p.name} › deploys › term`)
  assert.equal(ev.title, 'Laki: Allow Bash needed')
  const b = await rig.rpc('alertShow', { text: 'from a script' })
  assert.equal((await until(() => app.events.find(e => e.ev === 'alert' && e.id === b.id), 'the second')).origin, 'message from a script (in no Laki tab)')
})

test('a notice and what waited survive a daemon restart (alerts.json, 0600): the notice as it was, an interrupted question as a notice that says so', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fix-login' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  const n = await rig.rpc('noticeShow', { text: 'Ready for review', to: w.id })
  const asking = rig.cli('notice', 'Merge', 'fix-login?', '--choice', 'Merge', '--choice', 'Later', '--to', `${w.id}/1`)
  await until(() => existsSync(join(rig.data, 'alerts.json')) && readFileSync(join(rig.data, 'alerts.json'), 'utf8').includes('Merge fix-login?'), 'kept')
  assert.equal(statSync(join(rig.data, 'alerts.json')).mode & 0o777, 0o600)
  await rig.stop()
  assert.notEqual((await asking).code, 0, 'its caller got an error')
  await rig.start()
  const ws = await rig.connect()
  t.after(() => ws.close())
  const kept = await until(() => ws.events.find(e => e.ev === 'notice' && e.id === n.id), 'the notice, again')
  assert.deepEqual([kept.text, kept.to], ['Ready for review', { ws: w.id, name: 'fix-login' }])
  const back = await until(() => ws.events.find(e => e.ev === 'notice' && /Laki restarted while this waited/.test(e.text)), 'the question, as a notice')
  assert.match(back.text, /Merge fix-login\?$/)
  assert.deepEqual([back.choices, back.to.tab, back.to.ws], [[], tab, w.id], 'Open goes to its tab; nothing to pick')
  // closed: not kept for the next start
  await rig.rpc('alertAnswer', { id: back.id })
  await rig.rpc('alertAnswer', { id: n.id })
  await until(() => !readFileSync(join(rig.data, 'alerts.json'), 'utf8').includes('fix-login'), 'gone from the file')
})

test('an alert whose caller goes while it waits (its socket closed) takes its card with it', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const { port } = rig.info()
  const stop = new AbortController()
  const asked = fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${rig.app}`, 'content-type': 'application/json' }, body: JSON.stringify({ method: 'alertShow', params: { text: 'Deploy now?', choices: ['Yes', 'No'] } }), signal: stop.signal }).catch(() => 'aborted')
  const q = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Deploy now?'), 'its card')
  stop.abort()
  assert.equal(await asked, 'aborted')
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'its card goes')
  assert.deepEqual(await rig.rpc('alertAnswer', { id: q.id, choice: 'Yes' }), { gone: true })
})

test("laki mcp's laki_alert cancelled by its client (notifications/cancelled): its call aborted, its card gone at once, no answer to it", async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = rig.cliProc('mcp')
  t.after(() => p.kill())
  let out = ''
  p.stdout.on('data', d => (out += d))
  const send = (o: object) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n')
  send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } })
  send({ id: 2, method: 'tools/call', params: { name: 'laki_alert', arguments: { text: 'Ship it?', choices: ['Yes', 'No'] } } })
  const q = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Ship it?'), 'the card')
  const at = Date.now()
  send({ method: 'notifications/cancelled', params: { requestId: 99, reason: 'not one of its' } }) // another id: nothing
  send({ method: 'notifications/cancelled', params: { requestId: 2, reason: 'the user stopped' } })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'its card goes')
  assert.ok(Date.now() - at < 5000, 'at once, not at ALERT_WAIT')
  send({ id: 3, method: 'ping' })
  await until(() => out.includes('"id":3'), 'the next answer')
  assert.deepEqual(out.trim().split('\n').map(l => JSON.parse(l).id), [1, 3], 'no answer to the cancelled call')
})

test('A20: laki_popup: a modal or a popover, no script in it, its choices answered; a bot on its own only as its Alerts & popups allows, 3 an hour', async t => {
  const rig = await fresh(t)
  await assert.rejects(rig.rpc('popupShow', { body: '# hi' }), /app isn't open/)
  const ws = await rig.connect()
  t.after(() => ws.close())
  await assert.rejects(rig.rpc('popupShow', { body: '  ' }), /what should it show/)
  await assert.rejects(rig.rpc('popupShow', { body: 'x'.repeat((512 << 10) + 1) }), /512 KB at most/)
  // HTML: its script dropped (the renderer's frame runs none either); shown only
  const one = await rig.rpc('popupShow', { title: 'Report', body: '<h1>Done</h1><script>alert(1)</script><p>3 PRs</p><script src=x>' })
  assert.deepEqual([one.shown, one.mode], [true, 'modal'])
  const ev = await until(() => ws.events.find(e => e.ev === 'popup' && e.id === one.id), 'the popup event')
  assert.equal(ev.body, '<h1>Done</h1><p>3 PRs</p>')
  assert.doesNotMatch(ev.body + ev.text, /script|alert\(/i)
  // with choices: it waits for a pick, one of its own
  const asked = rig.rpc('popupShow', { body: 'Ship it?', mode: 'popover', choices: ['Ship', 'Wait'] })
  const q = await until(() => ws.events.find(e => e.ev === 'popup' && e.body === 'Ship it?'), 'the question')
  assert.deepEqual([q.mode, q.choices], ['popover', ['Ship', 'Wait']])
  await assert.rejects(rig.rpc('popupAnswer', { id: q.id, choice: 'Later' }), /not one of its choices/)
  await rig.rpc('popupAnswer', { id: q.id, choice: 'Wait' })
  assert.deepEqual(await asked, { id: q.id, choice: 'Wait' })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'it goes')
  // quiet: a popover, whatever was asked
  await rig.rpc('dndSet', { minutes: 30 })
  assert.equal((await rig.rpc('popupShow', { body: 'quiet one' })).mode, 'popover')
  await rig.rpc('dndSet', { off: true })

  // a bot's, on its own (no message of the user's in its chat): notice, the default, takes notices and popovers
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Watcher' })
  assert.equal(bot.alerts, undefined)
  const as = { by: 'ai', chat: `bot:${bot.id}`, bot: bot.id, botKey: BOT_KEY }
  await assert.rejects(rig.rpc('popupShow', { ...as, body: 'A modal' }), /Watcher's Settings › Alerts & popups allows notices and popovers only/)
  await assert.rejects(rig.rpc('alertShow', { ...as, text: 'Over every app' }), /not sent|allows notices and popovers only/)
  assert.equal((await rig.rpc('popupShow', { ...as, body: 'A card', mode: 'popover' })).mode, 'popover')
  // all: modals and alerts too, 3 an hour on its own in all
  await assert.rejects(rig.rpc('botSet', { id: bot.id, alerts: 'loud' }), /alerts: off, notice, all/)
  // only the window sets it: the CLI's token, a bot's own tools are refused
  const { port, token } = rig.info()
  const plain = (params: object) => fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'botSet', params }) }).then(x => x.json())
  for (const by of [{}, { bot: bot.id, botKey: BOT_KEY }]) assert.match(String((await plain({ id: bot.id, alerts: 'all', ...by })).error), /only Laki's window sets a bot's level, folders, sites, inbox, alerts|change one of the user's bots/, JSON.stringify(by))
  assert.equal((await rig.rpc('botSet', { id: bot.id, alerts: 'all' })).alerts, 'all')
  assert.equal((await rig.rpc('popupShow', { ...as, body: 'A modal' })).mode, 'modal')
  assert.equal((await rig.rpc('alertShow', { ...as, text: 'Over every app' })).shown, true)
  await assert.rejects(rig.rpc('noticeShow', { ...as, text: 'a fourth' }), /3 alerts, notices or popups an hour/)
  // off: none on its own
  assert.equal((await rig.rpc('botSet', { id: bot.id, alerts: 'off' })).alerts, 'off')
  await assert.rejects(rig.rpc('noticeShow', { ...as, text: 'quiet please' }), /is Off on its own/)
  assert.equal((await rig.rpc('botSet', { id: bot.id, alerts: 'notice' })).alerts, undefined) // the default: kept as none
})

test('U57: a laki alert with a picture, how far it is, and words with its pick', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'shots' })
  const from = { ws: w.id, tab: (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id).id }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  writeFileSync(join(w.path, 'a.png'), png)
  writeFileSync(join(w.path, 'a.txt'), 'x')
  writeFileSync(join(rig.home, 'out.png'), png)
  // an agent's: its own workspace's files only, a picture
  await assert.rejects(rig.rpc('alertShow', { text: 'x', image: join(rig.home, 'out.png'), from }), /not a file you can show|no temp files/)
  await assert.rejects(rig.rpc('alertShow', { text: 'x', image: 'a.txt', from }), /a PNG or a JPEG/)
  await assert.rejects(rig.rpc('alertShow', { text: 'x', progress: 'soon', from }), /a number from 0 to 100/)
  const asked = rig.rpc('alertShow', { text: 'Keep it?', image: 'a.png', progress: '140 Uploading', note: true, choices: ['Keep', 'Change'], from })
  const ev = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Keep it?'), 'the alert')
  assert.deepEqual([ev.image.name, ev.image.kind, ev.progress, ev.note], ['a.png', 'image', { at: 100, label: 'Uploading' }, true])
  assert.match((await rig.rpc('popupFile', { id: `${ev.id}-pic`, n: 0 })).image, /^data:image\/png;base64,/)
  // closing the whole picture's window answers nothing
  assert.deepEqual(await rig.rpc('popupAnswer', { id: `${ev.id}-pic` }), { gone: true })
  await assert.rejects(rig.rpc('alertAnswer', { id: ev.id, choice: 'Keep', note: 'fine\u202Eenif' }), /characters you can't see/)
  await assert.rejects(rig.rpc('alertAnswer', { id: ev.id, choice: 'Keep', note: 'x'.repeat(501) }), /500 characters/)
  await rig.rpc('alertAnswer', { id: ev.id, choice: 'Change', note: ' a darker blue ' })
  assert.deepEqual(await asked, { id: ev.id, choice: 'Change', note: 'a darker blue' })
  // one that took no note
  const plain = rig.rpc('alertShow', { text: 'Ship?', choices: ['Ship'], from })
  const e2 = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'Ship?'), 'the plain one')
  assert.equal(e2.note, undefined)
  await assert.rejects(rig.rpc('alertAnswer', { id: e2.id, choice: 'Ship', note: 'now' }), /it takes no note/)
  await rig.rpc('alertAnswer', { id: e2.id, choice: 'Ship' })
  assert.deepEqual(await plain, { id: e2.id, choice: 'Ship' })
  // the CLI, in no tab: a path from where it runs; the note on the next line
  const cli = rig.cli('alert', 'From here?', '--image', join(rig.home, 'out.png'), '--progress', '60', '--note', '--choice', 'Yes')
  const e3 = await until(() => ws.events.find(e => e.ev === 'alert' && e.text === 'From here?'), "the CLI's")
  assert.deepEqual([e3.image.name, e3.progress], ['out.png', { at: 60 }])
  await rig.rpc('alertAnswer', { id: e3.id, choice: 'Yes', note: 'go' })
  assert.equal((await cli).out.trim(), 'Yes\ngo')
})

test('F36: the view says which windows wait: one Recording mode hides only that it waits, and a client kept to other projects none of it', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'secret-work' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  const asked = rig.rpc('popupShow', { title: 'Rotate it?', body: 'x', choices: ['Yes'], from: { tab, ws: w.id } })
  const up = await until(() => rig.rpc('state').then(v => v.popups?.[0]), 'it waits')
  assert.deepEqual([up.title, up.tab, up.ws], ['Rotate it?', tab, w.id])
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  const hid = (await rig.rpc('state')).popups[0]
  assert.deepEqual([hid.id, hid.title, hid.ws, hid.hid], [up.id, '', undefined, true])
  await rig.rpc('settingsSet', { recording: false })
  const v = await rig.rpc('state')
  assert.deepEqual(onlyProjects(v, [p.id]).popups?.map(x => x.id), [up.id])
  assert.deepEqual(onlyProjects(v, ['another']).popups, [])
  await rig.rpc('popupAnswer', { id: up.id, choice: 'Yes' })
  assert.equal((await asked).choice, 'Yes')
  assert.deepEqual((await rig.rpc('state')).popups, [])
})

test('A46: a window changed in place by its id: two a second at most, its owner’s alone; closed by you: told, never up again; one that waits gets its new choices', async t => {
  const rig = await fresh(t, { env: { LAKI_ALERTS_A_TAB: '3' } })
  const ws = await rig.connect()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const [tab, other] = [(await rig.rpc('tabNew', { ws: w.id })).id, (await rig.rpc('tabNew', { ws: w.id })).id]
  const show = (o: object, by = tab) => rig.rpc('popupShow', { from: { tab: by, ws: w.id }, ...o })
  const evs = (id: string) => ws.events.filter(e => e.ev === 'popup' && e.id === id)
  const { id } = await show({ title: 'Build', body: '0%' })
  for (let i = 1; i <= 10; i++) {
    assert.deepEqual(await show({ id, body: `${i * 10}%` }), { id, shown: true, updated: true })
    await sleep(90)
  }
  await until(() => evs(id).at(-1)?.body === '100%', 'the newest')
  const up = evs(id).slice(1)
  assert.ok(up.length <= 3, `${up.length} events for 10 changes`) // and past the tab's 3 windows a minute
  assert.deepEqual([up.at(-1).title, up.at(-1).update, up.at(-1).notify], ['Build', true, undefined], 'what it wasn’t given stays')
  // another tab's, a made-up one: the same refusal
  await assert.rejects(show({ id, body: 'x' }, other), /no window \w+ of yours/)
  await assert.rejects(show({ id: 'made-up', body: 'x' }), /no window made-up of yours/)
  await assert.rejects(show({ id, body: 'x'.repeat((512 << 10) + 1) }), /512 KB at most/)
  // closed by you
  await rig.rpc('popupAnswer', { id })
  assert.deepEqual(await show({ id, body: 'more' }), { id, closed: true })
  assert.equal(evs(id).at(-1).body, '100%')
  // one that only showed asks now: the change waits for the answer; a change of one that waits: its new choices
  const two = (await show({ title: 'Plan', body: 'one' })).id
  const asked = show({ id: two, body: 'Which?', choices: ['A', 'B'] })
  await until(() => rig.rpc('state').then(v => v.popups?.length === 1), 'it waits')
  await assert.rejects(show({ id: two, choices: [] }), /it waits for an answer/)
  assert.deepEqual(await show({ id: two, choices: ['B', 'C'], title: 'Plan 2' }), { id: two, shown: true, updated: true })
  assert.equal((await rig.rpc('state')).popups[0].title, 'Plan 2')
  // a window that connects now gets it as it is
  const late = await rig.connect()
  t.after(() => (ws.close(), late.close()))
  const got = await until(() => late.events.find(e => e.ev === 'popup' && e.id === two), 'told to the new window')
  assert.deepEqual([got.title, got.choices, got.update], ['Plan 2', ['B', 'C'], undefined])
  await assert.rejects(rig.rpc('popupAnswer', { id: two, choice: 'A' }), /not one of its choices/)
  await rig.rpc('popupAnswer', { id: two, choice: 'C' })
  assert.equal((await asked).choice, 'C')
  assert.deepEqual(await show({ id: two, body: 'late' }), { id: two, closed: true })
  // closed by its agent: who waited hears it
  const three = (await show({ body: 'x' })).id
  const left = show({ id: three, choices: ['Y'] })
  await until(() => rig.rpc('state').then(v => v.popups?.length === 1), 'it waits')
  assert.deepEqual(await show({ id: three, close: true }), { id: three, closed: true })
  assert.equal((await left).closed, true)
  assert.ok(ws.events.some(e => e.ev === 'alertDone' && e.id === three))
})

// A69: wait: false: the call comes back with the card's id; the pick, made after its caller is gone, goes to the
// asking tab's queue as Laki's line, the answer fenced
test('A69: a wait: false alert: its id at once, and the pick still reaches the tab after the caller went', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'asks' })
  const tab = (await until(() => rig.tab(w.id), 'its agent')).id
  await until(async () => /> $/m.test(await rig.rpc('screen', { target: tab })), 'the fake claude up')
  await rig.rpc('settingsSet', { steer: false }) // its answer in the queue, to read whole (R165: else into the turn)
  await rig.rpc('send', { target: tab, text: 'slow' }) // at work: what comes next is queued
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'running', 'it works')
  const r = await rig.rpc('alertShow', { text: 'Ship it?', choices: ['Ship', 'Wait'], wait: false, from: { ws: w.id, tab } })
  assert.deepEqual(Object.keys(r).sort(), ['id', 'waits'])
  await until(() => ws.events.find(e => e.ev === 'alert' && e.id === r.id), 'the card')
  await rig.rpc('alertAnswer', { id: r.id, choice: 'Ship' })
  const q = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.queue?.[0], 'in its queue')
  assert.match(q, new RegExp(`^\\[Laki\\] The user's answer to your card ${r.id} \\("[^"]+"\\):\\n\`\`\`text\\n\\{"choice":"Ship"\\}\\n\`\`\`$`))
  await assert.rejects(rig.rpc('alertShow', { text: 'Ship it?', choices: ['Ship'], wait: false }), /wait: false is for an agent in a Laki tab/)
  const sh = await rig.rpc('tabNew', { ws: w.id, kind: 'shell' })
  await assert.rejects(rig.rpc('alertShow', { text: 'Ship it?', choices: ['Ship'], wait: false, from: { ws: w.id, tab: sh.id } }), /wait: false is for an agent/, "a shell's: no queue to answer into")
})

// A83: codex's Accept edits only in its sandbox (codexBoxed); an agent may start it there, never bypass; a helper's
// agent that waits on a permission puts one card on the screen, a question its bot may answer none, and the card goes
// as the tab goes on
test('A83: codex acceptEdits from an agent only sandboxed; a waiting helper raises one screen card, closed as it goes on', async t => {
  assert.equal(codexBoxed('codex', 'acceptEdits'), true)
  assert.equal(codexBoxed('codex', 'acceptEdits', undefined, true), false, 'its sandbox off')
  assert.equal(codexBoxed('codex', 'acceptEdits', '-s danger-full-access'), false)
  assert.equal(codexBoxed('codex', 'acceptEdits', '--dangerously-bypass-approvals-and-sandbox'), false)
  assert.equal(codexBoxed('codex', 'bypassPermissions'), false)
  assert.equal(codexBoxed('claude', 'acceptEdits'), false)
  const rig = await fresh(t)
  const ev = await rig.connect()
  t.after(() => ev.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cards' })
  const lead = await until(() => rig.tab(ws.id), 'its agent')
  const from = { ws: ws.id, tab: lead.id }
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex', perm: 'acceptEdits', prompt: 'fix it', from })
  assert.equal(boxed.perm, 'acceptEdits')
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'codex', perm: 'acceptEdits', sandbox: false, prompt: 'x', from }), /never asks|sandbox/)
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'codex', perm: 'bypassPermissions', prompt: 'x', from }), /never asks/)
  assert.equal((await rig.rpc('tabNew', { ws: ws.id, preset: 'codex', prompt: 'x', from })).perm, 'auto', "codex an agent starts: Settings' mode, auto")
  // a helper (the lead agent's) that asks a question its bot or parent may answer: no card
  const helper = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'helper', from })
  await until(async () => /> $/m.test(await rig.screen(helper.id)), 'claude up')
  await rig.rpc('send', { target: helper.id, text: 'quizzes' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === helper.id)?.status === 'waiting', 'it asks')
  await sleep(2500)
  assert.equal(ev.events.filter(e => e.ev === 'alert').length, 0, 'a question: none')
  // a permission: one card, Open tab and Allow and Deny; gone as the tab goes on
  const helper2 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', name: 'helper', from })
  await until(async () => /> $/m.test(await rig.screen(helper2.id)), 'claude up')
  const helperId = helper2.id
  await rig.rpc('send', { target: helperId, text: 'perm bash :: npm run build' })
  const card = await until(() => ev.events.find(e => e.ev === 'alert' && /waits for you/.test(e.text)), 'a card on screen', 15000)
  assert.deepEqual(card.choices, ['Open tab', 'Allow', 'Deny'])
  assert.match(card.text, /helper 2 in cards waits for you: Bash npm run build/)
  await sleep(1500)
  assert.equal(ev.events.filter(e => e.ev === 'alert').length, 1, 'once per wait')
  await rig.rpc('answer', { tab: helperId, pick: 'first' })
  await until(() => ev.events.find(e => e.ev === 'alertDone' && e.id === card.id), 'closed as it went on', 8000)
})
