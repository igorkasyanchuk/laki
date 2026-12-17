import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, until } from './helpers.ts'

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
