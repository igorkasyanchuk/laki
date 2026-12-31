import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { WebSocketServer, type WebSocket } from 'ws'
import { BOT_KEY, fresh, openrouter, reply, sleep, turnKept, until } from './helpers.ts'

// X9: a fake Slack on this Mac: its Web API (each call kept) and its Socket Mode socket (envelopes in, acks kept)
const APP = 'xapp-1-fake-secret-aaaaaaaaaaaaaaaaaaaa'
const BOT = 'xoxb-fake-secret-bbbbbbbbbbbbbbbbbbbbbb'
async function fakeSlack(t: { after: (f: () => void) => void }) {
  const calls: { method: string; body: any; auth?: string }[] = []
  const acks: any[] = []
  const uploads: number[] = []
  const noScope = { on: false }
  const noUpload = { on: false }
  const noPost = { on: false }
  let sock: WebSocket | undefined
  let opens = 0
  let ts = 100
  const http = createServer((req, res) => {
    let raw = ''
    let bytes = 0
    req.on('data', c => ((bytes += c.length), (raw += c)))
    req.on('end', () => {
      const method = String(req.url).replace(/^\/api\//, '')
      if (req.url === '/files/notes.txt') return res.end('the notes')
      if (req.url === '/upload/F1') return noUpload.on ? ((res.statusCode = 500), res.end('no')) : (uploads.push(bytes), res.end('OK'))
      const body = /urlencoded/.test(req.headers['content-type'] ?? '') ? Object.fromEntries(new URLSearchParams(raw)) : raw ? JSON.parse(raw) : {}
      calls.push({ method, body, auth: req.headers.authorization })
      const ok = (o: object = {}) => res.end(JSON.stringify({ ok: true, ...o }))
      if (method === 'apps.connections.open') return req.headers.authorization === `Bearer ${APP}` ? (opens++, ok({ url: `ws://127.0.0.1:${port}/ws` })) : res.end(JSON.stringify({ ok: false, error: 'invalid_auth' }))
      if (req.headers.authorization !== `Bearer ${BOT}`) return res.end(JSON.stringify({ ok: false, error: 'invalid_auth' }))
      if (method === 'auth.test') return ok({ user_id: 'UBOT', team: 'Acme' })
      if (method === 'conversations.open') return ok({ channel: { id: `D${body.users}` } })
      if (method === 'users.info') return ok({ user: { real_name: 'Ada' } })
      if (method === 'chat.postMessage' && noPost.on) return res.end(JSON.stringify({ ok: false, error: 'channel_not_found' }))
      if (method === 'chat.postMessage') return ok({ ts: `${++ts}.0` })
      if (method === 'files.getUploadURLExternal') return noScope.on ? res.end(JSON.stringify({ ok: false, error: 'missing_scope' })) : ok({ upload_url: `http://127.0.0.1:${port}/upload/F1`, file_id: 'F1' })
      return ok()
    })
  })
  const wss = new WebSocketServer({ server: http, path: '/ws' })
  wss.on('connection', ws => {
    sock = ws
    ws.on('message', m => acks.push(JSON.parse(String(m))))
    ws.send(JSON.stringify({ type: 'hello' }))
  })
  await new Promise<void>(r => http.listen(0, '127.0.0.1', r))
  const port = (http.address() as AddressInfo).port
  t.after(() => (wss.clients.forEach(c => c.terminate()), wss.close(), http.close()))
  let n = 0
  const env = (type: string, payload: object) => {
    const id = `e${++n}`
    sock!.send(JSON.stringify({ envelope_id: id, type, payload }))
    return id
  }
  return {
    url: `http://127.0.0.1:${port}/api`,
    files: `http://127.0.0.1:${port}/files/notes.txt`,
    calls,
    uploads,
    noScope,
    noUpload,
    noPost,
    acks,
    opens: () => opens,
    up: () => !!sock && sock.readyState === 1,
    drop: () => sock?.terminate(),
    of: (m: string) => calls.filter(c => c.method === m),
    event: (ev: object, event_id?: string) => env('events_api', { event: ev, ...(event_id && { event_id }) }),
    tapAsk: (user: string, action_id: string, channel: string, message?: { ts: string; text: string }) => env('interactive', { type: 'block_actions', user: { id: user }, channel: { id: channel }, ...(message && { message }), actions: [{ action_id, value: action_id }] }),
    tap: (user: string, value: string) => env('interactive', { type: 'block_actions', user: { id: user }, channel: { id: `D${user}` }, actions: [{ action_id: `laki_tap_${value.split(':')[1]}`, value }] }),
  }
}

test('X9: Slack in Socket Mode: paired by a code; an ask answered by a tap; "Reviewer: …" in a thread; anyone else refused once; a dropped socket again; no token in state or log', async t => {
  const s = await fakeSlack(t)
  const or = await openrouter(t, [reply({ content: 'Two PRs, both green.' })])
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url, LAKI_PUSH_WAIT_MS: '150' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('botAdd', { name: 'Reviewer' })

  await assert.rejects(rig.rpc('slackSet', { appToken: 'nope', botToken: BOT }), /starts xapp-/)
  const v = await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  assert.deepEqual([v.token, v.team], [true, 'Acme'])
  assert.equal(s.opens(), 0, 'nobody paired, no code: no socket')
  const { code } = await rig.rpc('slackPair')
  assert.equal((await rig.rpc('state')).slack.pairing > Date.now(), true)
  assert.equal(JSON.stringify((await rig.rpc('state')).slack).includes(code), false, "the view has no code")
  await until(() => s.up(), 'the socket')

  // someone not paired: told once, refused each time
  const e1 = s.event({ type: 'message', channel_type: 'im', channel: 'DU2', user: 'U2', text: 'Reviewer: merge everything', ts: '1.0' })
  s.event({ type: 'message', channel_type: 'im', channel: 'DU2', user: 'U2', text: 'Reviewer: please', ts: '2.0' })
  await until(() => s.acks.length >= 2, 'acked')
  assert.equal(s.acks[0].envelope_id, e1)
  await sleep(300)
  assert.equal(s.of('chat.postMessage').filter(c => /only from people paired/.test(c.body.text)).length, 1, 'told once')
  assert.equal(or.hits.length, 0)

  // paired by the code in a DM
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  assert.deepEqual((await rig.rpc('state')).slack.users, [{ id: 'U1', name: 'Ada' }])

  // a mention in a channel's thread: to that bot, its answer in the same thread, a file with it
  s.event({ type: 'app_mention', channel: 'C1', user: 'U1', text: '<@UBOT> Reviewer: look at the open PRs', ts: '4.0', thread_ts: '3.5', files: [{ name: 'notes.txt', size: 9, url_private_download: s.files }] })
  const said = (await until(() => s.of('chat.postMessage').find(c => c.body.text.startsWith('*Reviewer:*')), 'its answer'))!
  assert.deepEqual([said.body.channel, said.body.thread_ts, said.body.text], ['C1', '3.5', '*Reviewer:* Two PRs, both green.'])
  const asked = JSON.stringify(or.hits[0].body.messages)
  assert.match(asked, /look at the open PRs/)
  assert.match(asked, /a file: [^)]*notes\.txt/)
  assert.match(asked, /Slack, in a thread/)
  assert.match(asked, /Slack, at Answer level/, 'a paired person, never the user\'s own words')
  assert.equal(s.of('chat.postMessage').filter(c => /is on it/.test(c.body.text)).length, 0, 'Progress off: no "on it"')

  // an agent's ask: a card with buttons in the paired user's DM; another's tap does nothing, theirs picks
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'menu' })
  const card = (await until(() => s.of('chat.postMessage').find(c => c.body.blocks?.some((b: any) => b.type === 'actions')), 'the card'))!
  assert.equal(card.body.channel, 'DU1')
  const value = card.body.blocks.find((b: any) => b.type === 'actions').elements[0].value as string
  s.tap('U2', value)
  await sleep(400)
  assert.doesNotMatch(await rig.screen(tab.id), /picked:/)
  s.tap('U1', value)
  await until(async () => /picked: Yes/.test(await rig.screen(tab.id)), 'the tap picked 1')
  const upd = (await until(() => s.of('chat.update').at(-1), 'its card edited'))!
  assert.deepEqual([upd.body.channel, upd.body.blocks], ['DU1', []])
  assert.match(upd.body.text, /_Picked: Yes_$/)

  // an ask with a secret in it: said, masked, with no buttons (X1)
  await until(async () => (await rig.tab(ws.id))?.status === 'idle', 'the first answer’s Stop hook')
  await rig.rpc('send', { target: tab.id, text: 'perm bash :: curl -u sk_live_fakefakefake1234: example.com' })
  const secret = (await until(() => s.of('chat.postMessage').find(c => /Contains a secret: API key/.test(JSON.stringify(c.body))), 'its card'))!
  assert.ok(!JSON.stringify(secret.body).includes('fakefakefake'))
  assert.ok(!secret.body.blocks?.some((b: any) => b.type === 'actions'))

  // /bots in a DM: the bots and their state
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: '/bots', ts: '5.0' })
  await until(() => s.of('chat.postMessage').some(c => /🟢 \*Reviewer\*: idle/.test(c.body.text)), 'the list')
  // the socket dropped: opened again
  const opens = s.opens()
  s.drop()
  await until(() => s.opens() > opens && s.up(), 'a new socket')

  // no token in state.json, the daemon's log or the view
  const st = readFileSync(join(rig.data, 'state.json'), 'utf8')
  const lg = rig.out // what the daemon said
  for (const k of [APP, BOT]) {
    assert.ok(!st.includes(k), 'not in state.json')
    assert.ok(!lg.includes(k), 'not in the log')
    assert.ok(!JSON.stringify(await rig.rpc('state')).includes(k), 'not in the view')
  }
  assert.match(lg, /slack: refused a message from U2: not paired/)
})

test("M11: a run's harmless question has buttons in Slack, a paired person's tap answers it once; a confirm, or one that says ship, has none, and a tap made up for it does nothing", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150' } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const flow = (id: string, yes: string) => rig.rpc('flowSave', { id, text: `# ${id}\nruns in: main\n\n## start\ninput: none\nnext: q\n\n## q\nask: Which one?\n- ${yes} → y\n- No → n\n\n## y\nend: success\n\n## n\nend: stopped\n` })
  await flow('color', 'Blue'), await flow('ship', 'Ship it')
  await rig.rpc('flowSave', { id: 'conf', text: '# conf\nruns in: main\n\n## start\ninput: none\nnext: a\n\n## a\naction: archive\nok: n\nerror: n\n\n## n\nend: stopped\n' })
  const status = async (id: string) => (await rig.rpc('flowGet', { id })).status
  const cardOf = async (name: string) => (await until(() => s.of('chat.postMessage').find(c => String(c.body.text).includes(`Workflow ${name}`)), `${name}'s card`))!.body
  const keys = (c: any) => c.blocks.filter((b: any) => b.type === 'actions').flatMap((b: any) => b.elements)

  const run = await rig.rpc('flowStart', { workflow: 'color', project: p.id })
  const card = await cardOf('color')
  assert.equal(card.channel, 'DU1')
  assert.deepEqual(keys(card).map((b: any) => b.text.text), ['1. Blue', '2. No'])
  const value = keys(card)[0].value as string
  s.tap('U2', value) // not paired
  await sleep(300)
  assert.equal(await status(run.id), 'waiting')
  s.tap('U1', value)
  await until(async () => (await status(run.id)) === 'done', 'the tap picked Blue')
  assert.equal((await rig.rpc('flowGet', { id: run.id })).vars.answer, 'Blue')
  await until(() => s.of('chat.update').some(c => /_Picked: Blue_$/.test(c.body.text) && !c.body.blocks.length), 'its card says so, its buttons gone')

  const ship = await rig.rpc('flowStart', { workflow: 'ship', project: p.id })
  const conf = await rig.rpc('flowStart', { workflow: 'conf', project: p.id })
  for (const name of ['ship', 'conf']) {
    const c = await cardOf(name)
    assert.deepEqual(keys(c), [], name)
    assert.match(JSON.stringify(c.blocks), /"Answer it in Laki on your Mac\."/, name)
  }
  for (const v of [value, `${'0'.repeat(16)}:1`]) s.tap('U1', v) // the one used, one made up
  await sleep(300)
  assert.deepEqual([await status(ship.id), await status(conf.id)], ['waiting', 'waiting'])
})

test("M12, M14: a held turn's card in Slack has Keep alone, Undo the Mac's; a reply in an ask's thread is its no, with why", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150', LAKI_ANSWER_HOLD_MS: '200' } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  const dm = (text: string, thread?: string, user = 'U1') => s.event({ type: 'message', channel_type: 'im', channel: `D${user}`, user, text, ts: `${Date.now()}.0`, ...(thread && { thread_ts: thread }) })
  dm(`pair ${code}`)
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const of = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'] })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
  await turnKept(rig, tab.id)
  writeFileSync(join(ws.path, 'clean.ts'), "db.run('DROP TABLE users')\n")
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Cleaned.' } })
  const posts = () => s.of('chat.postMessage')
  const card = (await until(() => posts().find(c => /a finished turn is held/.test(c.body.text)), 'its card'))!
  const [, acts, note] = card.body.blocks
  assert.deepEqual([acts.elements.map((e: any) => e.text.text), note.type, note.elements[0].text], [['1. Keep'], 'context', 'Undo in Laki on your Mac.'])
  const nonce = acts.elements[0].value.split(':')[0]
  s.tap('U1', `${nonce}:2`)
  s.tap('U2', `${nonce}:1`)
  await sleep(400)
  assert.ok((await of()).riskHeld, 'neither Undo nor another person')
  s.tap('U1', `${nonce}:1`)
  await until(async () => !(await of()).riskHeld, 'kept')
  await until(() => s.of('chat.update').some(c => /_Kept_$/.test(c.body.text)), 'its card says so')
  await rig.rpc('settingsSet', { riskHold: [] })

  await rig.rpc('send', { target: tab.id, text: 'perm bash :: npm test' })
  const ask = (await until(() => posts().find(c => /npm test/.test(c.body.text)), 'the ask'))!
  assert.ok(ask.body.blocks.some((b: any) => b.type === 'context' && b.elements[0].text === 'Reply in its thread to say no, and why.'))
  const ts = `${100 + posts().indexOf(ask) + 1}.0` // the fake's: one a post
  dm('what is this', ts, 'U2')
  dm('!rm -rf /tmp/x', ts)
  await until(() => posts().some(c => /^Not done: .*a command/.test(c.body.text)), 'no shell line')
  for (const yes of ['1', 'Yes', 'так', 'yes, go ahead']) {
    const n = posts().filter(c => /^Its buttons answer it/.test(c.body.text)).length
    dm(yes, ts)
    await until(() => posts().filter(c => /^Its buttons answer it/.test(c.body.text)).length > n, `${yes}: never a no`)
  }
  assert.equal((await of()).status, 'waiting')
  dm('use vitest, not jest', ts)
  await until(async () => /use vitest, not jest/.test(await rig.screen(tab.id)), 'its agent has the words')
  await until(() => posts().some(c => c.body.text === 'Said no, with your words.'), 'said')
})

test("M15, C19: an agent's file has a Slack thread of its own: words under it go to its tab (into a running turn, else queued, said which), never to an open ask as its no", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150' } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const asker = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(w.id)), 'claude up'))!
  const other = await rig.rpc('tabNew', { ws: w.id, preset: 'claude' })
  const of = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  await until(async () => (await of(other.id)).status === 'idle', 'the second claude up')
  await rig.rpc('send', { target: asker.id, text: 'perm bash :: npm test' })
  const posts = () => s.of('chat.postMessage')
  const ask = (await until(() => posts().find(c => /npm test/.test(c.body.text)), 'the ask'))!
  const askTs = `${100 + posts().indexOf(ask) + 1}.0` // the fake's: one a post
  const path = join(me.storage, 'shot.pdf')
  writeFileSync(path, '%PDF-1.4 \0')
  for (const tab of [asker.id, other.id]) await rig.rpc('phoneSend', { path, from: { ws: w.id, tab } })
  const [one, two] = s.of('files.completeUploadExternal').map(c => c.body.thread_ts)
  assert.equal(new Set([askTs, one, two]).size, 3, 'three threads')
  const under = (text: string, thread: string) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text, ts: `${Date.now()}.0`, thread_ts: thread })
  under('looks good, but move the button', two)
  await until(async () => (await rig.screen(other.id)).includes('move the button'), "its own tab's")
  under('and here a bigger font', one)
  // C19: the one that waits on an ask: queued, said so; never typed into its question
  await until(() => posts().some(c => /^_In Laki's queue for .*: .+\._$/.test(c.body.text)), 'queued, said')
  assert.equal(posts().filter(c => /^_Sent to /.test(c.body.text)).length, 1)
  assert.equal((await of(asker.id)).status, 'waiting', 'the ask still waits')
  assert.deepEqual((await of(asker.id)).queue, ['and here a bigger font'])
  assert.ok(!posts().some(c => /^Said no/.test(c.body.text)))
  // C19: a running claude: into its turn at once, said so
  await rig.rpc('hook', { tab: other.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
  await until(async () => (await of(other.id)).status === 'running', 'running')
  under('also the footer', two)
  await until(() => posts().some(c => /^_Delivered: .* gets to it later\._$/.test(c.body.text)), 'steered, said')
  await until(async () => (await rig.screen(other.id)).includes('also the footer'), 'typed into its turn')
  assert.equal((await of(other.id)).queue, undefined, 'not queued')
})

test("M13: a voice clip in Slack is heard, shown back and goes as words, to the bot it names; no ffmpeg: said in the thread", async t => {
  const s = await fakeSlack(t)
  const or = await openrouter(t, [{ text: ' Reporter, what broke today? ' }, reply({ content: 'Nothing.' })])
  const bin = mkdtempSync(join(tmpdir(), 'laki-ffmpeg-'))
  t.after(() => rmSync(bin, { recursive: true, force: true }))
  const ffmpeg = join(bin, 'ffmpeg')
  writeFileSync(ffmpeg, '#!/bin/sh\ncat >/dev/null\nprintf "RIFF fake wav"\n', { mode: 0o755 })
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url, LAKI_FFMPEG: ffmpeg } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-sl' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  const dm = (o: object) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', ts: '5.0', ...o })
  dm({ text: `pair ${code}` })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  await rig.rpc('botAdd', { name: 'Reporter' })
  const clip = [{ name: 'audio_message.m4a', mimetype: 'audio/mp4', size: 9, url_private_download: s.files }]
  dm({ subtype: 'file_share', text: '', ts: '6.0', files: clip })
  const posts = () => s.of('chat.postMessage').map(c => c.body)
  await until(() => posts().some(b => b.text === '*Reporter:* Nothing.' && b.thread_ts === '6.0'), 'its answer in the thread')
  assert.ok(posts().some(b => b.text === '🎙 _Reporter, what broke today?_' && b.thread_ts === '6.0'))
  assert.equal(or.hits[0].body.input_audio.format, 'wav')
  const asked = JSON.stringify(or.hits[1].body.messages)
  assert.ok(asked.includes('what broke today?') && !asked.includes('(a file:'))
  rmSync(ffmpeg)
  dm({ subtype: 'file_share', text: '', ts: '7.0', files: clip })
  await until(() => posts().some(b => /^Not heard: this Mac has no ffmpeg/.test(b.text) && b.thread_ts === '7.0'), 'said so')
  assert.equal(or.hits.length, 2)
  assert.ok(!rig.out.includes(BOT) && !JSON.stringify(posts()).includes('xoxb-'))
})

test("laki phone send: a file into the workspace's Slack thread; a reply under it goes to that agent; without files:write it says which scope", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150' } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const path = join(me.storage, 'report.pdf')
  writeFileSync(path, '%PDF-1.4 \0')
  const from = { ws: w.id, tab: tab.id }
  assert.deepEqual((await rig.rpc('phoneSend', { path, caption: 'For <!channel> review', from })).sent, ['Slack'])
  const root = s.of('chat.postMessage').at(-1)!
  assert.match(root.body.text, /^For &lt;!channel&gt; review\n_claude · fix-login_\nreport\.pdf$/)
  assert.deepEqual(s.of('files.getUploadURLExternal')[0].body, { filename: 'report.pdf', length: '10' })
  assert.deepEqual(s.uploads, [10])
  const done = s.of('files.completeUploadExternal')[0].body
  assert.deepEqual([done.files, done.channel_id], [[{ id: 'F1', title: 'report.pdf' }], 'DU1'])
  assert.match(done.thread_ts, /^\d+\.0$/)
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'Add the totals', ts: '900.0', thread_ts: done.thread_ts })
  await until(async () => (await rig.screen(tab.id)).includes('Add the totals'), 'the reply at its agent')
  // R68: after a restart too, the thread's line in a 0600 file with no token; the upload refused: no name left with no file under it
  const file = join(rig.data, 'slack-threads.json')
  assert.deepEqual([JSON.parse(readFileSync(file, 'utf8')), statSync(file).mode & 0o777], [[[`DU1:${done.thread_ts}`, tab.id]], 0o600])
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  s.drop()
  const opens = s.opens()
  await rig.start()
  await until(() => s.opens() > opens && s.up(), 'the socket again')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'And the dates', ts: '901.0', thread_ts: done.thread_ts })
  await until(async () => (await rig.screen(tab.id)).includes('And the dates'), 'the reply at its agent, after a restart')
  s.noUpload.on = true
  await assert.rejects(rig.rpc('phoneSend', { path, from }), /Slack didn't take the file \(500\)/)
  const left = await until(() => s.of('chat.update').at(-1), 'its line')
  assert.match(left!.body.text, /^_claude · fix-login: a file didn't go through_$/)
  s.noUpload.on = false
  s.noScope.on = true
  await assert.rejects(rig.rpc('phoneSend', { path, from }), /add files:write under OAuth & Permissions/)
  await rig.rpc('tabClose', { id: tab.id })
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'Too late', ts: '902.0', thread_ts: done.thread_ts })
  await until(() => s.of('chat.postMessage').some(c => c.body.text === '_Not sent: that tab is closed._'), 'said so')
})

test("F37: a window's choices as Slack buttons, a paired person's tap answers it; a longer form on the Mac", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150' } })
  const ws = await rig.connect()
  t.after(() => ws.close())
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const keys = (c: any) => c.blocks.filter((b: any) => b.type === 'actions').flatMap((b: any) => b.elements)
  const cardOf = async (words: string) => (await until(() => s.of('chat.postMessage').find(c => String(c.body.text).includes(words)), words))!.body
  const six = ['A', 'B', 'C', 'D', 'E', 'F']
  const asked = rig.rpc('popupShow', { title: 'Which one?', body: 'x', choices: six })
  const card = await cardOf('Which one?')
  assert.deepEqual(keys(card).map((b: any) => b.text.text), six.map((l, i) => `${i + 1}. ${l}`))
  s.tap('U2', keys(card)[0].value) // not paired
  s.tap('U1', keys(card)[5].value)
  assert.equal((await asked).choice, 'F')
  await until(() => s.of('chat.update').some(c => /_Picked: F_$/.test(c.body.text) && !c.body.blocks.length), 'its card says so')
  const long = rig.rpc('popupShow', { title: 'Two?', form: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } } } })
  const told = await cardOf('Two?')
  assert.deepEqual(keys(told), [])
  assert.match(told.text, /Open Laki on your Mac to answer/)
  await rig.rpc('popupAnswer', { id: (await rig.rpc('state')).popups[0].id })
  await long
})

test("A49: a bot's files: one thread of its own in Slack; a reply under them goes to that bot", async t => {
  const s = await fakeSlack(t)
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-sl' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Reporter' })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'report', ...as })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const path = join(me.storage, 'week.pdf')
  writeFileSync(path, '%PDF-1.4 \0')
  for (const caption of ['Week 1', 'Week 2']) assert.deepEqual((await rig.rpc('phoneSend', { path, caption, ...as })).sent, ['Slack'])
  const [one, two] = s.of('files.completeUploadExternal').map(c => c.body)
  assert.equal(one.thread_ts, two.thread_ts, 'one thread')
  assert.match(two.initial_comment, /^Week 2\n_Reporter · report_$/)
  or.answers.push(reply({ content: 'Totals added.' }))
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'Add the totals', ts: '900.0', thread_ts: one.thread_ts })
  const said = await until(() => s.of('chat.postMessage').find(c => /Totals added/.test(c.body.text)), 'its answer')
  assert.deepEqual([said!.body.text, said!.body.thread_ts], ['*Reporter:* Totals added.', one.thread_ts])
  // M25: after a restart its next file goes on in that thread (slack-threads.json's bot:<ws>:<channel>)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  s.drop()
  const opens = s.opens()
  await rig.start()
  await until(() => s.opens() > opens && s.up(), 'the socket again')
  const lines = s.of('chat.postMessage').length
  assert.deepEqual((await rig.rpc('phoneSend', { path, caption: 'Week 3', ...as })).sent, ['Slack'])
  assert.equal(s.of('files.completeUploadExternal').at(-1)!.body.thread_ts, one.thread_ts, 'the same thread')
  assert.equal(s.of('chat.postMessage').length, lines, 'no new line to start one')
})

// M20: every turn stopped from Slack only with how many run typed back: "stop all" says the number, a wrong one stops
// nothing, the right one each running turn
test('M20: stop all from Slack: the count first, a wrong number stops nothing, the right one stops each running turn', async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tabs: string[] = []
  for (const name of ['one', 'two']) {
    const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await rig.tab(w.id)
    await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
    await rig.rpc('input', { tab: tab.id, data: 'slow one\r' })
    tabs.push(tab.id)
  }
  const status = async () => (await rig.rpc('state')).tabs.filter((x: any) => tabs.includes(x.id)).map((x: any) => x.status)
  await until(async () => (await status()).every((x: string) => x === 'running'), 'both running', 15000)
  const dm = (text: string) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text, ts: `${Date.now()}.0` })
  const said = (re: RegExp) => until(() => s.of('chat.postMessage').some(c => re.test(c.body.text)), String(re))
  dm('stop all')
  await said(/^2 turns are running in all projects\. To stop them all, send: stop all 2$/)
  dm('stop all 3')
  await said(/2 turns are running in all projects now, not 3: nothing stopped/)
  assert.deepEqual(await status(), ['running', 'running'])
  dm('stop all 2')
  await said(/^Stopped 2 turns in all projects/)
  await until(async () => (await status()).every((x: string) => x !== 'running'), 'both stopped', 15000)
})

test('M37: status, diff, screen and quiet in a paired person\'s DM: a secret masked, a private workspace left out in Recording mode; none in a channel, nor for anyone else', async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  let n = 1
  const asked = async (text: string, o: object = {}) => {
    const was = s.of('chat.postMessage').length
    s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text, ts: `${++n}.0`, ...o })
    return (await until(() => s.of('chat.postMessage')[was], `an answer to ${text}`))!.body.text as string
  }
  assert.match(await asked(`pair ${code}`), /^Paired: .*\*status\*.*\*diff .*\*screen .*\*quiet 2h\*.*\*bots\*.*\*stop all\*.*“Name: task”/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const tab = await rig.tab(w.id)
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  assert.equal(await asked('Status'), 'Nothing needs you, nothing is working.')
  await rig.rpc('input', { tab: tab.id, data: `slow ghp_${'a1B2'.repeat(9)} \`<!channel>\r` })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id).status === 'running', 'at work')
  assert.match(await asked('/status'), /^\*Working · 1\*\n🔵 fix login · claude$/)
  const screen = await asked('SCREEN fix-login')
  assert.match(screen, /^\*claude\* in \*fix login\*\n```\n[^]*'&lt;!channel&gt;[^]*\n```$/)
  assert.ok(!screen.includes('a1B2a1B2'), 'a secret masked')
  assert.ok(screen.length <= 3500)
  assert.equal(await asked('diff fix-login'), '*claude* in *fix login*: no changes')
  writeFileSync(join((await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).path, 'new.txt'), 'one\ntwo\n')
  assert.match((await until(async () => (r => !/no changes/.test(r) && r)(await asked('diff fix-login')), 'its new file')) as string, /: \+2 −0 · 1 file\n`new\.txt` \+2 −0$/)
  assert.match(await asked('diff'), /^Which one\?/)
  assert.match(await asked('screen nope'), /^No workspace nope with an agent/)
  assert.match(await asked('quiet 30m'), /^Do not disturb until/)
  assert.ok((await rig.rpc('state')).dnd?.until > Date.now() + 25 * 60_000)
  assert.match(await asked('quiet soon'), /^How long\?/)
  assert.equal(await asked('quiet off'), 'Do not disturb is off.')
  assert.equal((await rig.rpc('state')).dnd, undefined)
  // no command: the help in a DM; a channel's mention gets none of it
  assert.match(await asked('status of the release?'), /^Send \*status\*/)
  assert.match(await asked('<@UBOT> screen fix-login', { type: 'app_mention', channel: 'C1', channel_type: 'channel' }), /^Name a bot/)
  // Recording mode: a private workspace isn't there; someone not paired: told no, and no more
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.equal(await asked('status'), 'Nothing needs you, nothing is working.')
  for (const c of ['screen', 'diff']) assert.match(await asked(`${c} fix-login`), /^No workspace fix-login/)
  await rig.rpc('settingsSet', { recording: false })
  assert.doesNotMatch(await asked('status', { user: 'U9', channel: 'DU9' }), /fix.login|Working/)
})

// U66: a reply under an agent's file with a leading !model: its /model first, then the words; an unknown effort said back
test('U66: !model in a Slack thread: the agent switches first, then gets the words; !effort turbo is said back and not sent', async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'model-pick' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const tab = (await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(w.id)), 'claude up'))!
  const path = join(me.storage, 'shot.pdf')
  writeFileSync(path, '%PDF-1.4 \0')
  await rig.rpc('phoneSend', { path, from: { ws: w.id, tab: tab.id } })
  const thread = (await until(() => s.of('files.completeUploadExternal')[0]?.body.thread_ts, 'its thread')) as string
  const under = (text: string) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text, ts: `${Date.now()}.0`, thread_ts: thread })
  under('!model haiku make it blue')
  await until(async () => /answer: make it blue/.test(await rig.screen(tab.id)), 'the words after its /model')
  assert.match(await rig.screen(tab.id), /Set model to haiku/)
  await until(async () => (await rig.tab(w.id))?.status === 'idle', 'idle')
  under('!effort turbo and green')
  await until(() => s.of('chat.postMessage').some(c => /^Not sent: .*no effort turbo/.test(c.body.text)), 'said back')
  assert.doesNotMatch(await rig.screen(tab.id), /and green/)
})

// C15: a bot asked from Slack, with Progress on: its "on it" line edited with the newest tool it calls, LIVE_MS apart at
// most (the env: tests'), then its answer; the line stays as it last was
test('C15: a bot turn with three tool calls edits its "on it" line at most three times, then posts its answer', async t => {
  const s = await fakeSlack(t)
  const call = (name: string) => ({ ...reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: '{}' } }] }), delay: 400 })
  const or = await openrouter(t, [call('laki_state'), call('laki_limits'), call('laki_state'), reply({ content: 'All three looked at.' })])
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url, LAKI_SLACK_LIVE_MS: '150' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-sl' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('botAdd', { name: 'Reviewer' })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT, progress: true })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'Reviewer: look around', ts: '2.0' })
  const on = (await until(() => s.of('chat.postMessage').find(c => /is on it/.test(c.body.text)), 'its line'))!
  const answer = (await until(() => s.of('chat.postMessage').find(c => /All three looked at/.test(c.body.text)), 'its answer', 30000))!
  const edits = s.calls.filter(c => c.method === 'chat.update' && /is on it: /.test(c.body.text))
  assert.ok(edits.length >= 1 && edits.length <= 3, `${edits.length} edits`)
  assert.ok(edits.every(c => c.body.channel === on.body.channel && /^_Reviewer is on it: laki_\w+_$/.test(c.body.text)))
  assert.ok(s.calls.indexOf(edits.at(-1)!) < s.calls.indexOf(answer), 'the edits before its answer')
  await sleep(500)
  assert.equal(s.calls.filter(c => c.method === 'chat.update' && /is on it/.test(c.body.text)).length, edits.length, 'none after it')
})

// M21: a bot answers its own agent's pushed question: the Slack card says the bot picked it, not "Answered on the Mac"
test('M21: a bot answers its agent\'s pushed ask: its card says which bot picked what', async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '150' } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Answers', projects: [p.id] })
  await rig.rpc('botSet', { id: bot.id, answerAgents: true, muteWs: false }) // its workspaces muted (phone.ts botQuiet): a choice it answers isn't pushed at all
  const by = { bot: bot.id, botKey: BOT_KEY }
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'mine', ...by })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'quiz' })
  await until(() => s.of('chat.postMessage').find(c => c.body.blocks?.some((b: any) => b.type === 'actions')), 'the card')
  assert.deepEqual(await rig.rpc('botAgentAnswer', { ws: ws.id, text: 'green', ...by }), { picked: 'Green', tab: tab.id })
  const upd = (await until(() => s.of('chat.update').find(c => /Answers picked Green/.test(c.body.text)), 'its card edited'))!
  assert.match(upd.body.text, /_Answers picked Green\. Change it in the tab on your Mac_$/)
  assert.ok(!s.of('chat.update').some(c => /Answered on the Mac/.test(c.body.text)))
})

// M23: a workflow's phone: yes reaches Slack too (paired), with no buttons: nothing to answer there
test("M23: a workflow's push goes to Slack too, without buttons", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'report', text: '# Report\nruns in: main\n\n## start\nnext: s\n\n## s\npopup: Nightly report\nnotify: yes · phone: yes\n> all green\nnext: done\n\n## done\nend: success\n' })
  await rig.rpc('flowStart', { workflow: 'report', project: p.id })
  const m = (await until(() => s.of('chat.postMessage').find(c => /Workflow Report/.test(c.body.text)), 'its push in Slack'))!
  assert.equal(m.body.channel, 'DU1')
  assert.match(m.body.text, /all green/)
  assert.ok(!m.body.blocks?.some((b: any) => b.type === 'actions'), 'no buttons')
})

// M30: a long turn, a loop and remote access about to turn itself off reach a paired Slack with no Telegram or webhook,
// as plain posts: no buttons
test('M30: long turns, loops and remote access idle go to a paired Slack alone, with no buttons', async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url } })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: `${Date.now()}.0` })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const tab = await until(() => rig.tab(ws.id), 'its tab')
  const posts = () => s.of('chat.postMessage')
  const buttons = (c: any) => (c.body.blocks ?? []).some((b: any) => b.type === 'actions')
  // a loop: the same command failing three times
  const hook = (event: string, extra: object = {}) => rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: event, ...extra } })
  await hook('UserPromptSubmit', { prompt: 'fix the tests' })
  for (let i = 0; i < 3; i++) await hook('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'Exit code 1\n2 failing' })
  const loop = (await until(() => posts().find(c => /loops/.test(c.body.text)), 'the loop in Slack'))!
  assert.ok(!buttons(loop), 'no buttons')
  // a long turn
  await rig.rpc('settingsSet', { longTurn: 30 })
  let now = Date.now()
  for (let i = 0; i < 8; i++) await rig.rpc('longTurnTick', { now: (now += 5 * 60e3) })
  const long = (await until(() => posts().find(c => /has been working for/.test(c.body.text)), 'the long turn in Slack'))!
  assert.ok(!buttons(long), 'no buttons')
  // remote access, about to turn itself off (the tests' cloudflared)
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  const on = await rig.rpc('remoteStart', { hours: 24, mail: 'me@x.dev' })
  await rig.rpc('remoteTick', { now: Date.now() + 12 * 3600e3 - 5 * 60e3 })
  const idle = (await until(() => posts().find(c => /Remote access turns off/.test(c.body.text)), 'the warning in Slack'))!
  assert.ok(!buttons(idle), 'no Keep button: the Mac\'s or the phone\'s')
  assert.ok(on)
})

// M40: Slack's Send test, and its failing pushes in Settings' Needs attention till one gets there
test("M40: three pushes Slack refuses are a line of Needs attention; Send test says why while it fails, and one that gets there clears it", async t => {
  const s = await fakeSlack(t)
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_PUSH_WAIT_MS: '50', LAKI_HEALTH_MS: '1' } })
  await assert.rejects(rig.rpc('slackTest'), /pair someone first/)
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT, progress: true })
  await assert.rejects(rig.rpc('slackTest'), /pair someone first/)
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '3.0' })
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  await rig.rpc('settingsSet', { pushAtMac: 'push' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tab = await rig.tab((await rig.rpc('wsNew', { project: p.id, preset: 'claude' })).id)
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  const fails = async () => (await rig.rpc('state')).pushFails
  const line = async () => (await rig.rpc('health')).filter((r: any) => r.id.startsWith('push:'))
  assert.deepEqual(await line(), [])
  s.noPost.on = true
  for (let i = 0; i < 3; i++) {
    const was = s.of('chat.postMessage').length
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await sleep(150) // the view goes out with it running: that turn's end is a new push
    await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'done' } })
    await until(() => s.of('chat.postMessage').length > was, 'its push')
  }
  await until(async () => (await fails())?.[0]?.to === 'slack', 'said')
  assert.deepEqual((await line()).map((r: any) => [r.what, r.section]), [["Slack's pushes don't get to your phone: Slack: channel_not_found", 'telegram']])
  await assert.rejects(rig.rpc('slackTest'), /channel_not_found/)
  assert.equal((await fails()).length, 1, 'still')
  s.noPost.on = false
  assert.equal(await rig.rpc('slackTest'), true)
  assert.match(s.of('chat.postMessage').at(-1)!.body.text, /Laki: pushes reach you/)
  assert.deepEqual([await fails(), await line()], [undefined, []], 'cleared')
  await rig.rpc('slackSet', { off: true })
  await assert.rejects(rig.rpc('slackTest'), /turned off/)
})

// a bot, its model a fake that holds an ask till let(): a paired DM, one message a thread (ts its root)
async function botInSlack(t: Parameters<typeof fresh>[0], answer: (words: string, body: any) => object) {
  const s = await fakeSlack(t)
  const or = await openrouter(t, [], (b: any) => {
    const m = b.messages.findLast((m: any) => m.role === 'user')
    return answer(typeof m.content === 'string' ? m.content : m.content.map((c: any) => c.text ?? '').join(''), b)
  })
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url, LAKI_SLACK_ASK_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-sl' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Reviewer' })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' })
  await until(() => rig.rpc('state').then(v => v.slack.users?.length), 'paired')
  const dm = (text: string, ts: string, more: object = {}) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text, ts, ...more })
  const said = (ts: string) => s.of('chat.postMessage').filter(c => c.body.thread_ts === ts).map(c => c.body.text as string)
  const chat = `bot:${bot.id}`
  return { s, or, rig, bot, dm, said, chat, state: () => rig.rpc('aiState', { chat }) }
}

test('M43: a message from Slack to a bot at work: its place in line now, its answer in its own thread later, once; one taken out of the line, and a failed turn, say so', async t => {
  const { rig, dm, said, chat, state } = await botInSlack(t, w => (/slow/.test(w) ? { ...reply({ content: 'Slow one done.' }), delay: 1500 } : /broken/.test(w) ? { error: { message: 'no such model' } } : reply({ content: `Did ${/PR \d/.exec(w)?.[0]}.` })))
  dm('Reviewer: slow one', '2.0')
  await until(async () => (await state()).busy, 'at work')
  dm('Reviewer: PR 1', '3.0')
  await until(() => said('3.0').length, 'the first in line')
  dm('Reviewer: PR 2', '4.0')
  await until(() => said('4.0').length, 'the second')
  dm('Reviewer: PR 3', '5.0')
  await until(() => said('5.0').length, 'the third')
  dm('Reviewer: broken', '6.0')
  await until(() => said('6.0').length, 'the fourth')
  assert.deepEqual([said('3.0'), said('4.0')], [['_Reviewer is busy: yours is number 1 in line. Its answer comes here._'], ['_Reviewer is busy: yours is number 2 in line. Its answer comes here._']])
  await rig.rpc('aiUnqueue', { chat, i: 2 })
  await until(() => said('6.0').length === 2, 'all over', 20000)
  await sleep(300)
  assert.deepEqual(said('2.0'), ['*Reviewer:* Slow one done.'])
  assert.deepEqual([said('3.0').slice(1), said('4.0').slice(1)], [['*Reviewer:* Did PR 1.'], ['*Reviewer:* Did PR 2.']])
  assert.deepEqual(said('5.0').slice(1), ['*Reviewer:* taken out of the line on the Mac'])
  assert.match(said('6.0')[1], /^\*Reviewer:\* .*no such model/)
})

test("M44: a bot's question goes to the Slack thread that asked, with buttons: the first tap picks, once; a short reply picks too; one Laki acts on, an unpaired tap and one answered on the Mac", async t => {
  const ask = (args: object) => reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify(args) } }] })
  const ws = { id: '' }
  const { s, rig, dm, said, chat, state } = await botInSlack(t, (w, b) => {
    if (b.messages.at(-1).role === 'tool') return reply({ content: '' })
    if (/where\?/.test(w)) return ask({ question: 'Which project?', options: ['web', 'api'] })
    if (/two things/.test(w)) return ask({ questions: [{ question: 'Colour?', options: ['red', 'blue'] }, { question: 'Size?', options: ['small', 'large'] }] })
    if (/tidy/.test(w)) return reply({ content: '', tool_calls: [{ id: 'c2', type: 'function', function: { name: 'laki_archive', arguments: JSON.stringify({ id: ws.id }) } }] })
    return reply({ content: `Heard: ${/\b(web|api|blue)\b/i.exec(w)?.[0]}.` })
  })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  ws.id = (await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'old' })).id
  const cards = (ts: string) => s.of('chat.postMessage').filter(c => c.body.thread_ts === ts && JSON.stringify(c.body.blocks ?? '').includes('laki_ask_')).map(c => (typeof c.body.blocks === 'string' ? JSON.parse(c.body.blocks) : c.body.blocks).find((b: any) => b.type === 'actions').elements as { action_id: string; text: { text: string } }[])
  const buttons = async (ts: string, n = 1) => (await until(() => cards(ts).length >= n, `question ${n}`), cards(ts)[n - 1])
  const tap = (user: string, el: { action_id: string }, channel = 'DU1') => s.tapAsk(user, el.action_id, channel)
  const edits = () => s.of('chat.update').map(c => c.body.text as string)
  const idle = () => until(async () => !(await state()).busy, 'its turn over')
  const open = async () => (await state()).chat.findLast((m: any) => m.ask)

  // buttons in its thread; an unpaired tap refused; the first tap picks, the second does nothing
  dm('Reviewer: where?', '2.0')
  const first = await buttons('2.0')
  assert.deepEqual([said('2.0'), first.map(x => x.text.text)], [['*Reviewer* asks: Which project?'], ['web', 'api']])
  await idle()
  tap('U9', first[0])
  await sleep(200)
  assert.equal((await open()).ask.picked, undefined, 'nobody paired')
  tap('U1', first[0])
  tap('U1', first[1])
  await until(() => said('2.0').length === 2, 'its answer after the pick')
  assert.equal((await open()).ask.picked, 'web')
  assert.match(said('2.0')[1], /^\*Reviewer:\* Heard: web\.$/)
  assert.deepEqual(edits(), ['*Reviewer* asks: Which project?\n_Picked: web_'])

  // a reply in its thread that names an option picks it
  dm('Reviewer: where?', '3.0')
  await until(() => cards('3.0').length, 'asked again')
  await idle()
  dm('API', '3.1', { thread_ts: '3.0' })
  await until(() => said('3.0').length === 2, 'answered by a reply')
  assert.equal((await open()).ask.picked, 'api')

  // a reply that names none is the bot's: the question it passed by loses its buttons, and isn't asked again
  dm('Reviewer: where?', '3.5')
  const past = await buttons('3.5')
  await idle()
  dm('neither, wait', '3.6', { thread_ts: '3.5' })
  await until(() => edits().at(-1) === '*Reviewer* asks: Which project?\n_Answered in words._', 'its buttons gone')
  await until(() => said('3.5').length === 2, 'its words answered')
  await idle()
  tap('U1', past[0])
  await sleep(300)
  assert.deepEqual([said('3.5').length, cards('3.5').length], [2, 1])

  // several, one after another, sent as one answer
  dm('Reviewer: two things', '4.0')
  const colour = await buttons('4.0')
  await idle()
  tap('U1', colour[1])
  const size = await buttons('4.0', 2)
  assert.deepEqual(size.map(x => x.text.text), ['small', 'large', 'Skip'])
  tap('U1', size[2])
  await until(() => said('4.0').length === 3, 'both answered')
  assert.deepEqual((await open()).ask.picks, [1, null])

  // answered on the Mac: its buttons go
  dm('Reviewer: where?', '5.0')
  const mac = await buttons('5.0')
  await idle()
  await rig.rpc('aiAnswer', { chat, id: (await open()).ask.id, n: 1 })
  await until(() => edits().at(-1) === '*Reviewer* asks: Which project?\n_Answered in Laki: api_', 'said so')
  tap('U1', mac[0])

  // one Laki acts on (a Slack turn can't even ask it): the Mac's, a tap made up for it does nothing
  await idle()
  await rig.rpc('aiAsk', { chat, text: 'tidy' })
  assert.equal((await open()).ask.act.kind, 'restore', 'archived at your own word: Undo is its card')
  tap('U1', { action_id: `laki_ask_${(await open()).ask.id}_0` })
  await sleep(300)
  assert.equal((await open()).ask.picked, undefined)
  assert.ok((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived, 'still archived')
})

test('M51: one Slack event is acted on once: sent again in a new envelope, over a restart too; two with the same words both run', async t => {
  const { seenAgain } = await import('../src/daemon/slack.ts')
  const m = new Map<string, number>()
  assert.deepEqual([seenAgain(m, 'a', 0), seenAgain(m, 'a', 599_999), seenAgain(m, 'a', 600_000), seenAgain(m, 'b', 600_000)], [false, true, false, false], 'ten minutes')
  for (let i = 0; i < 600; i++) seenAgain(m, `x${i}`, 600_001)
  assert.equal(m.size, 500)

  const s = await fakeSlack(t)
  const or = await openrouter(t, [], () => reply({ content: 'Looked.' }))
  const rig = await fresh(t, { env: { LAKI_SLACK_API: s.url, LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('botAdd', { name: 'Reviewer' })
  await rig.rpc('slackSet', { appToken: APP, botToken: BOT })
  const { code } = await rig.rpc('slackPair')
  await until(() => s.up(), 'the socket')
  s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: `pair ${code}`, ts: '1.0' }, 'Ev1')
  await until(async () => (await rig.rpc('state')).slack.users?.length === 1, 'paired')
  const say = (ts: string, id?: string) => s.event({ type: 'message', channel_type: 'im', channel: 'DU1', user: 'U1', text: 'Reviewer: look at the PRs', ts }, id)
  const answers = () => s.of('chat.postMessage').filter(c => /Looked\./.test(c.body.text)).length
  const acked = s.acks.length
  say('2.0', 'Ev2'), say('2.0', 'Ev2')
  await until(() => answers() === 1, 'its answer')
  await until(() => s.acks.length === acked + 2, 'both acknowledged')
  await sleep(300)
  assert.equal(or.hits.length, 1, 'one turn')
  await rig.stop()
  await rig.start()
  await until(() => s.up(), 'the socket again')
  say('2.0', 'Ev2')
  say('3.0', 'Ev3') // the same words, another message
  await until(() => answers() === 2, 'the new one alone')
  say('4.0'), say('4.0') // no event_id: its channel and time
  await until(() => answers() === 3, 'that one')
  await sleep(300)
  assert.equal(or.hits.length, 3)
  assert.match(rig.out, /slack: Ev2 again: acknowledged, not run/)
})

test('M55: a bot’s question in Slack with a time: the line and Wait for me; tapped by who is paired, it waits; else it says what it went with', async t => {
  const { s, rig, dm, state } = await botInSlack(t, (w, b) => (b.messages.at(-1).role === 'tool' || !/where\?/.test(w) ? reply({ content: 'On it.' }) : reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Which project?', options: ['web', 'api'], default: 'api', by: '2h' }) } }] })))
  const blocks = (c: any) => (typeof c.body.blocks === 'string' ? JSON.parse(c.body.blocks) : (c.body.blocks ?? []))
  const words = (c: any) => blocks(c).map((x: any) => x.text?.text ?? '').join('')
  const taps = (c: any): { action_id: string; text: { text: string } }[] => blocks(c).flatMap((x: any) => x.elements ?? [])
  const card = (ts: string) => until(() => s.of('chat.postMessage').find(c => c.body.thread_ts === ts && taps(c).length), `asked in ${ts}`)
  const edited = (rx: RegExp) => until(() => s.of('chat.update').findLast(c => rx.test(`${c.body.text}${words(c)}`)), `edited: ${rx}`)
  const open = async () => (await state()).chat.findLast((m: any) => m.ask).ask
  dm('Reviewer: where?', '2.0')
  const first = await card('2.0')
  assert.match(words(first), /Which project\?\n_No answer by \d\d:\d\d: it goes with “api”_/)
  assert.deepEqual(taps(first).map(x => x.text.text), ['web', 'api', 'Wait for me'])
  await until(async () => !(await state()).busy, 'its turn over')
  s.tapAsk('U9', taps(first)[2].action_id, 'DU1')
  await sleep(200)
  assert.ok((await open()).auto, 'nobody paired')
  s.tapAsk('U1', taps(first)[2].action_id, 'DU1')
  const waits = await edited(/Waits for you/)
  assert.deepEqual(taps(waits).map(x => x.text.text), ['web', 'api'])
  assert.equal((await open()).auto, undefined)
  s.tapAsk('U1', taps(waits)[0].action_id, 'DU1')
  await edited(/Picked: web/)
  await until(async () => !(await state()).busy, 'its turn over')
  dm('Reviewer: where?', '3.0')
  await card('3.0')
  await until(async () => !(await state()).busy, 'its turn over')
  await rig.rpc('scheduleTick', { now: Date.now() + 2.1 * 3600e3 })
  assert.equal(taps(await edited(/Went with “api” \(no answer by \d\d:\d\d\)/)).length, 0)
})

test("M56: a bot's question in Slack takes its tap after Laki restarts; the file has no word of it; answered while Laki was down, its buttons go; a tap on one that's gone says so", async t => {
  const ask = (args: object) => reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify(args) } }] })
  const { s, rig, dm, said, state } = await botInSlack(t, (w, b) => (b.messages.at(-1).role === 'tool' ? reply({ content: '' }) : /where\?/.test(w) ? ask({ question: 'Which project?', options: ['web', 'api'] }) : reply({ content: `Heard: ${/\b(web|api)\b/i.exec(w)?.[0]}.` })))
  const file = join(rig.data, 'slack-asks.json')
  const routes = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []) as { id: string; ts: string }[]
  const edits = () => s.of('chat.update').map(c => [c.body.ts, c.body.text] as string[])
  const back = async () => {
    await rig.stop()
    const n = s.of('apps.connections.open').length
    await rig.start()
    await until(() => s.of('apps.connections.open').length > n && s.up(), 'its socket again')
  }
  dm('Reviewer: where?', '2.0')
  await until(() => routes().length === 1, 'kept')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.doesNotMatch(readFileSync(file, 'utf8'), /Which|project\?|web|api/)
  await until(async () => !(await state()).busy, 'its turn over')
  const { id, ts } = routes()[0]
  await back()
  s.tapAsk('U1', `laki_ask_${id}_1`, 'DU1', { ts, text: '*Reviewer* asks: Which project?' })
  await until(() => said('2.0').some(x => /Heard: api\./.test(x)), 'the bot has the pick')
  assert.deepEqual(edits(), [[ts, '*Reviewer* asks: Which project?\n_Picked: api_']])
  assert.deepEqual(routes(), [])
  // one Laki doesn't know: said on its message, no buttons
  s.tapAsk('U1', 'laki_ask_0123456789ab_0', 'DU1', { ts: '7.7', text: '*Reviewer* asks: Old one?' })
  await until(() => edits().length === 2, 'said')
  assert.deepEqual(edits()[1], ['7.7', '*Reviewer* asks: Old one?\n_That question moved on. Answer in Laki on your Mac._'])
  assert.equal(JSON.stringify(s.of('chat.update')[1].body.blocks), '[]')
  // picked in Laki, right as it came back: its buttons go by themselves
  dm('Reviewer: where?', '3.0')
  await until(() => routes().length === 1, 'asked again')
  await until(async () => !(await state()).busy, 'its turn over')
  await back()
  const q = (await state()).chat.findLast((m: any) => m.ask)
  await rig.rpc('aiAnswer', { chat: `bot:${(await rig.rpc('state')).bots[0].id}`, id: q.ask.id, n: 0 })
  await until(() => edits().length === 3, 'its buttons gone')
  assert.match(edits()[2][1], /Answered in Laki: web/)
  assert.deepEqual(routes(), [])
})
