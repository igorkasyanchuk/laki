// Settings › Telegram (daemon/telegram.ts) against a fake Bot API on this Mac (LAKI_TELEGRAM_API): the token kept off
// state.json, the view and the log; pairing by a one-time code; only the paired user's private chat counts; the long
// poll's 409 and 401; the old webhook format migrated
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { dayOf } from '../src/daemon/share.ts'
import { AGENT_NO, clientMethod, REMOTE_NO, TELEGRAM_OK } from '../src/daemon/gates.ts'
import { plainPush, webPushPayload } from '../src/daemon/push.ts'
import { spotOf } from '../src/shared/pwa.ts'
import { esc, pollFrom, redactLines, scrub, tgDiff, tgHtml, topicColor } from '../src/daemon/telegram.ts'
import { permDiff } from '../src/shared/ask.ts'
import { mdToTg, tgScreen } from '../src/shared/tgmd.ts'
import { AI_BACKENDS, wsWords } from '../src/shared/types.ts'
import { parse as parseFlow, quickWait, safeFlowButtons } from '../src/shared/workflow.ts'
import { lateAdd, lateDrop, lateSay, lateTake } from '../src/daemon/tgLate.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'
import { docx, locked, pptx, xlsx } from './office.ts'
import { zip } from './zip.ts'

const TOKEN = '11111:fake-secret-fake-secret-fake-secret'
const ME = 42 // the paired user (a private chat's id is its user's)
type Call = { method: string; tok: string; body: any; id?: number } // id: a sent message's
// the Bot API: getMe for TOKEN only, getUpdates from a queue (held a moment when empty, as a long poll is), a message id
// per sendMessage; next: the next getUpdates' error instead
async function bot(t: { after: (f: () => void) => void }, o: { topics?: boolean; noTopics?: boolean } = {}) {
  const calls: Call[] = []
  const queue: object[] = []
  let id = 0
  let msg = 100
  let next: object | undefined
  const broken = { on: false, words: false, polls: false, next: false } // A52: every file refused; M38: every message; M53: every poll, or each one after the next that brings something
  const gone = new Set<number>() // topics deleted in Telegram: a message there is refused
  const srv = createServer(async (q, r) => {
    const raw: Buffer[] = []
    for await (const c of q) raw.push(c as Buffer)
    // a file's upload is multipart: its fields, the file as { name, bytes }
    const form = /^multipart/.test(q.headers['content-type'] ?? '') ? Object.fromEntries(await Promise.all([...(await new Response(Buffer.concat(raw), { headers: { 'content-type': q.headers['content-type']! } }).formData())].map(async ([k, v]) => [k, typeof v === 'string' ? v : { name: v.name, bytes: v.size }]))) : undefined
    const body = form ? '' : Buffer.concat(raw).toString()
    if (q.url === `/file/bot${TOKEN}/photos/file_1.jpg`) return void r.writeHead(200).end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
    if (q.url === `/file/bot${TOKEN}/documents/notes.txt`) return void r.writeHead(200).end('my notes')
    if (q.url === `/file/bot${TOKEN}/voice/file_2.oga`) return void r.writeHead(200).end(Buffer.from('OggS fake opus'))
    const m = /^\/bot([^/]+)\/(\w+)$/.exec(q.url ?? '')
    const call: Call = { method: m?.[2] ?? '', tok: decodeURIComponent(m?.[1] ?? ''), body: form ?? (body ? JSON.parse(body) : {}) }
    calls.push(call)
    const ok = (result: unknown) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, result }))
    if (call.tok !== TOKEN) return void r.writeHead(401).end(JSON.stringify({ ok: false, error_code: 401, description: `Unauthorized: ${call.tok}` }))
    if (call.method === 'getMe') return ok({ id: 777, is_bot: true, first_name: 'Laki test', username: 'laki_test_bot', has_topics_enabled: o.topics })
    if (call.method === 'createForumTopic') return o.noTopics ? void r.writeHead(400).end(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: the chat is not a forum' })) : ok({ message_thread_id: 500 + calls.length, name: call.body.name, icon_color: call.body.icon_color })
    if (call.method === 'getUpdates') {
      if (next) return void (r.writeHead(200).end(JSON.stringify(next)), (next = undefined))
      if (broken.polls) return void r.writeHead(502).end(JSON.stringify({ ok: false, error_code: 502, description: 'Bad Gateway' })) // M53: nothing is acknowledged
      while ((queue[0] as any)?.update_id < (call.body.offset ?? 0)) queue.shift() // as Telegram: given till a poll asks past it
      for (let i = 0; i < 6 && !queue.length; i++) await sleep(50)
      if (r.socket?.destroyed) return // its daemon gone meanwhile: the updates wait for the next one
      if (broken.next && queue.length) Object.assign(broken, { next: false, polls: true })
      return ok([...queue])
    }
    if (call.method === 'getFile') return ok({ file_id: call.body.file_id, file_unique_id: 'u', file_path: call.body.file_id === 'big' ? undefined : call.body.file_id === 'doc' ? 'documents/notes.txt' : call.body.file_id === 'voice' ? 'voice/file_2.oga' : 'photos/file_1.jpg' })
    if (/^send/.test(call.method) && gone.has(Number(call.body.message_thread_id))) return void r.writeHead(400).end(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: message thread not found' }))
    if (broken.words && call.method === 'sendMessage') return void r.writeHead(403).end(JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }))
    if (broken.on && /^send(Photo|Document)$/.test(call.method)) return void r.writeHead(502).end(JSON.stringify({ ok: false, error_code: 502, description: 'Bad Gateway' }))
    if (call.method === 'sendPhoto' && call.body.photo.name === 'tall.png') return void r.writeHead(400).end(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: PHOTO_INVALID_DIMENSIONS' }))
    if (/^send(Message|Photo|Document)$/.test(call.method)) return ok({ message_id: (call.id = ++msg), chat: { id: call.body.chat_id, type: 'private' }, date: Math.floor(Date.now() / 1000) })
    ok(true)
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const now = () => Math.floor(Date.now() / 1000)
  return {
    calls,
    broken,
    gone,
    url: `http://127.0.0.1:${(srv.address() as { port: number }).port}`,
    of: (method: string) => calls.filter(c => c.method === method),
    fail: (e: object) => (next = e),
    // an update from someone (from, a chat), at a time (date: seconds ago)
    message: (text: string, o: { from?: number; chat?: number; type?: string; ago?: number; reply?: number; photo?: object[]; document?: object; voice?: object; thread?: number; group?: string } = {}) =>
      queue.push({ update_id: ++id, message: { message_id: 1000 + id, ...(o.group && { media_group_id: o.group }), from: { id: o.from ?? ME, first_name: 'Ada' }, chat: { id: o.chat ?? o.from ?? ME, type: o.type ?? 'private' }, date: now() - (o.ago ?? 0), ...(o.voice ? {} : o.photo || o.document ? { caption: text } : { text }), ...(o.photo && { photo: o.photo }), ...(o.document && { document: o.document }), ...(o.voice && { voice: o.voice }), ...(o.reply && { reply_to_message: { message_id: o.reply } }), ...(o.thread && { message_thread_id: o.thread, is_topic_message: true }) } }),
    tap: (data: string, o: { from?: number; chat?: number; type?: string } = {}) =>
      queue.push({ update_id: ++id, callback_query: { id: `q${id}`, from: { id: o.from ?? ME }, data, message: { message_id: 1, chat: { id: o.chat ?? o.from ?? ME, type: o.type ?? 'private' } } } }),
  }
}
const daemonLog = (rig: { data: string; out: string }) => rig.out + (existsSync(join(rig.data, 'daemon.log')) ? readFileSync(join(rig.data, 'daemon.log'), 'utf8') : '')
// a rig with its bot connected and the user paired at answer, its long poll running
async function paired(t: { after: (f: () => void) => void }, env: Record<string, string> = {}, o: { topics?: boolean; noTopics?: boolean } = {}) {
  const b = await bot(t, o)
  const rig = await fresh(t as never, { env: { LAKI_TELEGRAM_API: b.url, LAKI_TG_GAP_MS: '0', LAKI_PUSH_WAIT_MS: '150', LAKI_ANSWER_HOLD_MS: '200', ...env } })
  await rig.rpc('telegramSet', { token: TOKEN })
  const { link } = await rig.rpc('telegramPair')
  b.message(`/start ${new URL(link).searchParams.get('start')}`)
  await until(async () => (await rig.rpc('state')).telegram?.user, 'paired')
  await until(() => b.of('getUpdates').length >= 3, 'polling past the first batch')
  return { b, rig }
}

test('Telegram HTML: values escaped, the title bold, a long body folded; a token scrubbed anywhere', () => {
  const p = { event: 'waiting', workspace: 'fix<1>', tab: 't', agent: 'claude', question: 'Run a && b > c?' } as const
  assert.equal(tgHtml(p), '<b>claude in fix&lt;1&gt; is waiting for you</b>\nRun a &amp;&amp; b &gt; c?')
  assert.match(tgHtml({ ...p, question: 'x'.repeat(400) }), /\n<blockquote expandable>x{400}<\/blockquote>$/)
  assert.equal(esc('<&>'), '&lt;&amp;&gt;')
  assert.equal(scrub(`fetch https://api.telegram.org/bot${TOKEN}/getMe failed`, ''), 'fetch https://api.telegram.org/bot•••/getMe failed')
})

// an Edit ask's change on a phone: its file's line numbers, − and +, the shared indent trimmed, far kept lines folded,
// a long line cut, secrets masked (a key over several lines too); titles only and none drop it
test("Telegram: an Edit ask's diff, numbered and narrow, secrets masked; titles only drops it", () => {
  const file = ['a', '  b', '  c', '  d', '  if (x) {', '    old()', '  }', '  e', '  f', 'g'].join('\n')
  const d = permDiff('Edit', { old_string: '  b\n  c\n  d\n  if (x) {\n    old()\n  }\n  e\n  f', new_string: `  b\n  c\n  d\n  if (x) {\n    API_KEY = "fake-secret-value"\n    ${'y'.repeat(80)}\n  }\n  e\n  f` })!
  const html = tgDiff(d, file)
  assert.equal(html, `<pre>  ⋯\n4   d\n5   if (x) {\n6 −   old()\n6 +   API_KEY = ••••\n7 +   ${'y'.repeat(37)}…\n8   }\n9   e\n  ⋯</pre>`)
  assert.doesNotMatch(html, /fake-secret/)
  assert.match(tgDiff(d), /^<pre> {2}⋯\n3 {3}d\n/, 'its file unknown: from 1')
  // MultiEdit: each hunk at its own line, a later one shifted by the lines an earlier one added
  const m = permDiff('MultiEdit', { edits: [{ old_string: '  b', new_string: '  B\n  B2' }, { old_string: '    old()', new_string: '    fresh()' }] })!
  assert.equal(tgDiff(m, file), '<pre>2 − b\n2 + B\n3 + B2\n  ⋯\n6 −   old()\n7 +   fresh()</pre>')
  // a line permDiff cut (past 300): the hunk still found by what comes before it
  const wide = permDiff('Edit', { old_string: `  d\n  ${'z'.repeat(400)}`, new_string: '  d\n  short' })!
  assert.match(tgDiff(wide, `a\n  b\n  c\n  d\n  ${'z'.repeat(400)}\ng`), /^<pre>4 {3}d\n5 − z+…\n5 \+ short<\/pre>$/)
  const key = permDiff('Edit', { old_string: 'a', new_string: 'a\n-----BEGIN RSA PRIVATE KEY-----\nfakefakefake\n-----END RSA PRIVATE KEY-----' })!
  assert.doesNotMatch(tgDiff(key), /fakefake|BEGIN/)
  // a key over several lines keeps them: the line after it still numbered as in the file
  const after = permDiff('Edit', { old_string: 'a\nb', new_string: 'a\n-----BEGIN RSA PRIVATE KEY-----\nfakefakefake\n-----END RSA PRIVATE KEY-----\nb2' })!
  assert.equal(tgDiff(after, 'a\nb\nc'), '<pre>1   a\n2 − b\n2 + ••••\n3 + ••••\n4 + ••••\n5 + b2</pre>')
  assert.equal(redactLines('+Bearer\n+abcdefghijklmnopqrstuv\n+y'), '+Bearer\n••••\n+y', 'a line break in what it keeps: no line added')
  // a topic's icon: the nearest of Telegram's six to its workspace's color, else its project's, else by its id
  assert.equal(topicColor({ id: 'w', color: 'orange' }), 16478047)
  assert.equal(topicColor({ id: 'w', color: 'teal' }), 7322096)
  assert.ok([7322096, 16766590, 13338331, 9367192, 16749490, 16478047].includes(topicColor({ id: 'w', color: 'nope' })))
  // in a push: under its ask; titles only and none: no diff, nor its file read
  const p = { event: 'waiting', workspace: 'w', tab: 't', agent: 'claude', question: 'Edit: src/a.ts', diff: { text: d } } as const
  assert.match(tgHtml(p), /^<b>claude in w is waiting for you<\/b>\nEdit: src\/a\.ts\n<pre>/)
  for (const detail of ['titles', 'none'] as const) assert.equal(plainPush(detail, p).diff, undefined)
  assert.doesNotMatch(tgHtml(plainPush('titles', p)), /pre|old/)
})

test('P1: a bot token checked with getMe and kept off state.json, the view and the log; a wrong one refused without it', async t => {
  const b = await bot(t)
  const rig = await fresh(t, { env: { LAKI_TELEGRAM_API: b.url, LAKI_TG_GAP_MS: '0' } })
  await assert.rejects(rig.rpc('telegramSet', { token: 'not a token' }), /isn't a bot token/)
  const wrong = '11111:fake-secret-wrong-wrong-wrong-wrong'
  const e = await rig.rpc('telegramSet', { token: wrong }).then(() => '', (x: Error) => x.message)
  assert.match(e, /Unauthorized/)
  assert.ok(!e.includes(wrong) && !e.includes('fake-secret-wrong'), `no token in the error: ${e}`)
  const v = await rig.rpc('telegramSet', { token: TOKEN })
  assert.deepEqual([v.token, v.bot], [true, { username: 'laki_test_bot', name: 'Laki test', topics: false }])
  await assert.rejects(rig.rpc('telegramTest'), /pair your chat first/)
  await rig.rpc('telegramPair')
  await until(() => b.of('getUpdates').length, 'polling for the code')
  await rig.stop()
  const kept = readFileSync(join(rig.data, 'state.json'), 'utf8')
  assert.ok(kept.includes('laki_test_bot') && !kept.includes('fake-secret'), 'state.json: the bot, never its token')
  assert.ok(!daemonLog(rig).includes('fake-secret'), 'nor the log')
  assert.equal(readFileSync(join(rig.data, 'telegram-token'), 'utf8').trim(), TOKEN) // the rig has no Keychain: its 0600 file
  await rig.start()
  assert.ok(!JSON.stringify(await rig.rpc('stateOwn')).includes('fake-secret'), 'nor the whole view')
  // an agent, remote access or a trusted client never sets it up (gates.ts' tables; a client's are an allowlist)
  for (const m of ['telegramSet', 'telegramPair', 'telegramTest']) {
    assert.ok(AGENT_NO[m] && REMOTE_NO.has(m), m)
    assert.deepEqual(clientMethod(m, ['create', 'send', 'cmd', 'yolo', 'remove', 'ship']), { scope: undefined }, m)
  }
})

test('Touch ID on: pairing a chat and raising Telegram to control each take a ticket of their own; a lower level, a token or unpair none', async t => {
  const b = await bot(t)
  const rig = await fresh(t, { env: { LAKI_TELEGRAM_API: b.url, LAKI_TG_GAP_MS: '0' } })
  await rig.rpc('telegramSet', { token: TOKEN })
  await rig.rpc('settingsSet', { touchId: true })
  const ticket = async (what: string) => (await rig.rpc('ticketMint', { what })).ticket as string
  await assert.rejects(rig.rpc('telegramPair'), /to pair a Telegram chat with Laki, Laki asks for Touch ID first \(Settings › General\): do it in Laki's window/)
  await assert.rejects(rig.rpc('telegramPair', { touchTicket: await ticket('bypassNew') }), /Touch ID first/, "another action's")
  await assert.rejects(rig.rpc('telegramPair', { touchTicket: await ticket('telegramControl') }), /Touch ID first/, "control's")
  assert.match((await rig.rpc('telegramPair', { touchTicket: await ticket('telegramPair') })).link, /start=/)
  await assert.rejects(rig.rpc('telegramSet', { level: 'control' }), /to let Telegram start workspaces, stop turns and merge green PRs, Laki asks for Touch ID first/)
  await assert.rejects(rig.rpc('telegramSet', { level: 'control', touchTicket: await ticket('bypassNew') }), /Touch ID first/)
  await rig.rpc('telegramSet', { level: 'control', touchTicket: await ticket('telegramControl') })
  assert.equal((await rig.rpc('state')).telegram.level, 'control')
  await rig.rpc('telegramSet', { level: 'control' }) // already control: nothing more let in
  await rig.rpc('telegramSet', { level: 'answer' })
  await rig.rpc('telegramSet', { detail: 'titles' })
  await rig.rpc('telegramSet', { token: TOKEN }) // the same bot again
  await rig.rpc('telegramSet', { unpair: true })
})

test('P1: pairing: only a private /start with the live code pairs, once; a wrong, reused, group or expired code: nothing at all', async t => {
  const b = await bot(t)
  const rig = await fresh(t, { env: { LAKI_TELEGRAM_API: b.url, LAKI_TG_GAP_MS: '0', LAKI_TG_PAIR_MS: '2500' } })
  await rig.rpc('telegramSet', { token: TOKEN })
  const { link, until: end } = await rig.rpc('telegramPair')
  const code = new URL(link).searchParams.get('start')!
  assert.match(link, /^https:\/\/t\.me\/laki_test_bot\?start=[\w-]{22}$/)
  assert.ok(end > Date.now())
  assert.ok((await rig.rpc('state')).telegram.pairing, 'the view says a code waits, not which')
  assert.ok(!JSON.stringify(await rig.rpc('state')).includes(code), 'never the code itself')
  b.message('/start AAAAAAAAAAAAAAAAAAAAAA', { from: 66 }) // a guess
  b.message(`/start ${code}`, { from: 67, chat: -100, type: 'group' }) // in a group
  b.message('hello', { from: 68 })
  await until(() => b.of('getUpdates').length >= 3, 'those read')
  assert.equal((await rig.rpc('state')).telegram.user, undefined)
  assert.equal(b.of('sendMessage').length, 0, 'not a word to anyone')
  b.message(`/start ${code}`)
  await until(async () => (await rig.rpc('state')).telegram?.user, 'paired')
  assert.deepEqual([(await rig.rpc('state')).telegram.user.name, (await rig.rpc('state')).telegram.level], ['Ada', 'answer'])
  await until(() => b.of('sendMessage').some(c => c.body.chat_id === ME && /Paired with Laki/.test(c.body.text)), 'told')
  b.message(`/start ${code}`, { from: 69 }) // used: another user's try with it changes nothing
  await until(() => b.of('getUpdates').length >= 6, 'read')
  assert.equal((await rig.rpc('state')).telegram.user.name, 'Ada')
  // another person paired after an unpair starts at Answer, whatever the last one had
  await rig.rpc('telegramSet', { level: 'control' })
  await rig.rpc('telegramSet', { unpair: true })
  b.message(`/start ${new URL((await rig.rpc('telegramPair')).link).searchParams.get('start')}`, { from: 70 })
  await until(async () => (await rig.rpc('state')).telegram?.user, 'paired again')
  assert.equal((await rig.rpc('state')).telegram.level, 'answer')
  // a new code, run out before its /start
  await rig.rpc('telegramSet', { unpair: true })
  const late = new URL((await rig.rpc('telegramPair')).link).searchParams.get('start')
  await sleep(3000) // past LAKI_TG_PAIR_MS (2.5 s)
  b.message(`/start ${late}`)
  await sleep(500)
  assert.equal((await rig.rpc('state')).telegram.user, undefined, 'an expired code pairs nobody')
  assert.equal((await rig.rpc('state')).telegram.polling, undefined, 'and nothing polls once it ran out')
})

test('P1: a tap counts only from the paired user in their private chat, never a stale one; the message then says what was picked', async t => {
  const { b, rig } = await paired(t)
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'menu' })
  const push = (await until(() => b.of('sendMessage').find(c => c.body.reply_markup?.inline_keyboard?.length), 'the push with buttons'))!
  assert.equal(push.body.parse_mode, 'HTML')
  const nonce = push.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0]
  b.tap(`${nonce}:3`, { from: 99 }) // someone else's private chat
  b.tap(`${nonce}:3`, { from: 99, chat: ME }) // another user in a chat of the paired one's id
  b.tap(`${nonce}:3`, { chat: -5, type: 'group' }) // the paired user, in a group
  const polls = b.of('getUpdates').length
  await until(() => b.of('getUpdates').length >= polls + 2, 'those read')
  await sleep(300)
  assert.doesNotMatch(await rig.screen(tab.id), /picked:/)
  b.tap(`${nonce}:1`)
  await until(async () => /picked: Yes/.test(await rig.screen(tab.id)), 'the tap picked 1')
  const edit = (await until(() => b.of('editMessageText').at(-1), 'its message edited'))!
  assert.deepEqual([edit.body.message_id, edit.body.reply_markup], [push.id, { inline_keyboard: [] }])
  assert.match(edit.body.text, /<i>Picked: Yes<\/i>$/)
  await until(() => b.of('answerCallbackQuery').some(c => c.body.text === 'Picked: Yes'), 'the tap answered') // after the edit: the daemon answers once its takeTap is done
})

// S60: a rule for the night holds an ask: its push says the rule; Allow anyway takes two taps, the first answers nothing
test('S60: a push held by a rule for the night: its line, Allow anyway and the no; one tap of Allow anyway answers nothing, the second does', async t => {
  const { b, rig } = await paired(t)
  const at = new Date(Date.now() + 2 * 3600e3)
  await rig.rpc('guardAdd', { text: `until ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}, don't push` })
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('send', { target: tab.id, text: 'perm bash :: git push origin main' })
  const push = (await until(() => b.of('sendMessage').find(c => c.body.reply_markup?.inline_keyboard?.length), 'the push with buttons'))!
  assert.match(push.body.text, /Your rule until [^\n]+: don.{1,6}t push/)
  assert.deepEqual(push.body.reply_markup.inline_keyboard.map((r: any) => r[0].text), ['1. Allow anyway', '3. No'], 'no one-tap Allow, no standing one')
  const nonce = push.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0]
  b.tap(`${nonce}:1`)
  await until(() => b.of('answerCallbackQuery').some(c => /tap Allow anyway again/.test(c.body.text)), 'the first tap: asked again')
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id).status, 'waiting')
  b.tap(`${nonce}:1`)
  await until(async () => /picked: Yes/.test(await rig.screen(tab.id)), 'the second tap allowed it')
})

// M19: the same safe ask in two tabs: one push for both, named by their workspaces; one tap answers each
test('M19: two tabs asking the same npm test: one push with count 2, one tap answers both', async t => {
  const { b, rig } = await paired(t, { LAKI_PUSH_WAIT_MS: '1500' })
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const tabs = []
  for (const name of ['one', 'two']) {
    const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude', name })
    const tab = await rig.tab(ws.id)
    await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
    tabs.push(tab)
  }
  await Promise.all(tabs.map(tab => rig.rpc('send', { target: tab.id, text: 'perm bash :: npm test' })))
  const push = (await until(() => b.of('sendMessage').find(c => c.body.reply_markup?.inline_keyboard?.length), 'the push with buttons'))!
  assert.match(push.body.text, /2 agents ask the same \((one, two|two, one)\)/) // whichever's push goes first names itself first
  await sleep(2000)
  assert.equal(b.of('sendMessage').filter(c => c.body.reply_markup?.inline_keyboard?.length).length, 1, 'one push, not two')
  const nonce = push.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0]
  b.tap(`${nonce}:1`)
  for (const tab of tabs) await until(async () => /picked: Yes/.test(await rig.screen(tab.id)), `${tab.name} answered`)
})

test('P1: a message older than two minutes is dropped with a word; a tap in the first batch after a gap too', async t => {
  const { b, rig } = await paired(t)
  b.message('hello from the morning', { ago: 600 })
  await until(() => b.of('sendMessage').some(c => /Laki was off/.test(c.body.text)), 'told it was off')
  await rig.stop()
  b.tap('00112233aabbccdd:1') // made while Laki was off
  await rig.start()
  await until(() => b.of('answerCallbackQuery').some(c => /too old/.test(c.body.text)), 'the old tap dropped')
  // what waited is read at once (timeout 0); then a long poll, and a tap made during it is fresh
  const first = b.of('getUpdates').findLast(c => c.body.timeout === 0)!
  await until(() => b.calls.indexOf(b.of('getUpdates').at(-1)!) > b.calls.indexOf(first) && b.of('getUpdates').at(-1)!.body.timeout === 50, 'a long poll')
  b.tap('00112233aabbccdd:2')
  await until(() => b.of('answerCallbackQuery').some(c => c.body.text === 'That ask moved on'), 'a fresh tap: not too old')
})

test('P1: a 409 stops the poll and says to use a bot only for Laki (no webhook touched); a 401 turns it off with a notice', async t => {
  const { b, rig } = await paired(t)
  b.fail({ ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' })
  await until(async () => /a bot made only for Laki/.test((await rig.rpc('state')).telegram.notice ?? ''), 'the notice')
  assert.equal((await rig.rpc('state')).telegram.polling, undefined)
  assert.ok(!b.calls.some(c => /Webhook/i.test(c.method)), 'no deleteWebhook, no setWebhook')
  await rig.rpc('telegramSet', { off: false }) // on again: it polls again
  await until(async () => (await rig.rpc('state')).telegram.polling, 'polling again')
  b.fail({ ok: false, error_code: 401, description: 'Unauthorized' })
  await until(async () => (await rig.rpc('state')).telegram.off, 'off')
  assert.match((await rig.rpc('state')).telegram.notice, /refused the bot's token/)
  assert.ok(!daemonLog(rig).includes('fake-secret'), 'no token in the log')
})

test('P1: the old telegram webhook moves to Settings › Telegram: a private chat paired at answer, a group only a notice; the URL gone from state.json', async t => {
  const b = await bot(t)
  const rig = await fresh(t, { env: { LAKI_TELEGRAM_API: b.url, LAKI_TG_GAP_MS: '0' } })
  const sp = join(rig.data, 'state.json')
  for (const [chat, user] of [[String(ME), true], ['-100123', false]] as const) {
    await rig.stop()
    const st = JSON.parse(readFileSync(sp, 'utf8'))
    st.settings = { ...st.settings, webhook: { url: `${b.url}/bot${TOKEN}/sendMessage?chat_id=${chat}`, format: 'telegram', answer: true, done: true } }
    delete st.telegram
    writeFileSync(sp, JSON.stringify(st))
    await rig.start()
    const v = await rig.rpc('state')
    assert.equal(v.settings.webhook, undefined, 'no webhook left')
    assert.equal(!!v.telegram.user, user, chat)
    assert.equal(v.telegram.done, true)
    if (!user) assert.match(v.telegram.notice, /went to a group: .*Pair again/)
    await until(async () => (await rig.rpc('state')).telegram.bot?.username === 'laki_test_bot', 'its bot named')
    assert.ok(!readFileSync(sp, 'utf8').includes('fake-secret'), 'the token off state.json')
  }
  await assert.rejects(rig.rpc('settingsSet', { webhook: { url: 'https://example.com/x', format: 'telegram' } }), /its own section now/)
})

// an agent tab with claude up, its project and workspace
async function claude(rig: Awaited<ReturnType<typeof fresh>>) {
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  return { ws, tab }
}

test('P2: a reply to a push goes to its tab (a waiting ask: a choice by its number), a 👍 its receipt; never a ! line; across a restart', async t => {
  const { b, rig } = await paired(t)
  const { ws, tab } = await claude(rig)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  const done = (await until(() => b.of('sendMessage').find(c => c.body.disable_notification), 'the done push, silent'))!
  assert.match(done.body.text, /^<b>claude in .+ is done<\/b>\n.*hi/, 'with its last line')
  b.message('and the empty email too', { reply: done.id })
  await until(async () => /answer: and the empty email too/.test(await rig.screen(tab.id)), 'the reply sent to claude')
  await until(() => b.of('setMessageReaction').some(c => c.body.reaction[0].emoji === '👍'), 'the receipt')
  b.message('/Users/me/app/log.txt has it', { reply: done.id }) // a path, not a command
  await until(async () => /answer: \/Users\/me\/app\/log\.txt has it/.test(await rig.screen(tab.id)), 'a path sent as words')
  b.message('!rm -rf /', { reply: done.id })
  await until(() => b.of('sendMessage').some(c => /Not sent: .*a line that starts with !/.test(c.body.text)), 'a ! line refused')
  b.message('look at this\n!rm -rf /', { reply: done.id })
  await until(() => b.of('sendMessage').filter(c => /Not sent: .*a line that starts with !/.test(c.body.text)).length === 2, 'a later ! line too')
  b.message('\x01!id', { reply: done.id }) // controls typeInto strips: a ! line once typed
  b.message('hi\n\x1b[A!id', { reply: done.id })
  await until(() => b.of('sendMessage').filter(c => /Not sent: .*a line that starts with !/.test(c.body.text)).length === 4, 'a ! line behind controls too')
  assert.doesNotMatch(await rig.screen(tab.id), /answer: .*!id/)
  // a tab whose saved profile never asks: a reply to its push is refused, a message there as strong as a command
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'yolo', agent: 'claude', perm: 'bypassPermissions' }] })
  const yolo = await rig.rpc('tabNew', { ws: ws.id, preset: 'yolo' })
  await until(async () => /> $/m.test(await rig.screen(yolo.id)), 'the askless claude up')
  const pushes = b.of('sendMessage').filter(c => c.body.disable_notification).length
  await rig.rpc('send', { target: yolo.id, text: 'yo' })
  const yoDone = (await until(() => b.of('sendMessage').filter(c => c.body.disable_notification)[pushes], "the askless tab's push"))!
  b.message('more please', { reply: yoDone.id })
  await until(() => b.of('sendMessage').some(c => /Not sent: .*never asks/.test(c.body.text)), 'refused: it never asks')
  b.message('hello') // not a reply, no Talk here: where should it go? an agent's button each
  const where = (await until(() => b.of('sendMessage').find(c => /Where should this go/.test(c.body.text)), 'where to'))!
  assert.ok(where.body.reply_markup.inline_keyboard.some((r: any) => r[0].text.startsWith('💬 ')))
  // a waiting menu: its push, and a reply with a choice's number picks it
  await rig.rpc('send', { target: tab.id, text: 'menu' })
  const ask = (await until(() => b.of('sendMessage').find(c => c.body.reply_markup?.inline_keyboard?.length && !/Where should this go/.test(c.body.text)), 'the ask'))!
  // "yes" to the older push is words for later, never an Allow of what it asks now
  b.message('Yes', { reply: done.id })
  await until(() => b.of('sendMessage').some(c => /^In Laki's queue: claude asks something first/.test(c.body.text)), 'queued')
  assert.doesNotMatch(await rig.screen(tab.id), /picked:/)
  b.message('1', { reply: ask.id })
  await until(async () => /picked: Yes/.test(await rig.screen(tab.id)), 'the reply picked 1')
  await until(() => b.of('editMessageText').some(c => /<i>Picked: Yes<\/i>$/.test(c.body.text)), 'its push says so')
  await until(async () => /answer: Yes/.test(await rig.screen(tab.id)), 'the queued words went once it was free') // before the restart: a queue it left waits for Resume
  // the map outlives a restart: a reply to the done push still reaches its tab
  await rig.stop()
  await rig.start()
  await until(async () => (await rig.rpc('state')).telegram?.polling, 'polling again')
  await until(async () => (await rig.tab(ws.id)) && /> $/m.test(await rig.screen(tab.id)), 'claude back')
  await until(() => b.of('getUpdates').length > 0, 'polling')
  await sleep(400) // past the first batch (a gap's)
  b.message('after the restart', { reply: done.id })
  await until(async () => /answer: after the restart/.test(await rig.screen(tab.id)), 'still its tab')
})

test('P2: a photo or a file in a reply is saved through Laki and its path goes to the agent; past 20 MB refused', async t => {
  const { b, rig } = await paired(t)
  const { tab } = await claude(rig)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  const done = (await until(() => b.of('sendMessage').find(c => c.body.disable_notification), 'the done push'))!
  b.message('look', { reply: done.id, photo: [{ file_id: 'small', file_size: 10 }, { file_id: 'p1', file_size: 7 }] })
  await until(async () => /answer: look .*images\/[\w-]+\/\d+-\w+\.jpg/s.test((await rig.screen(tab.id)).replace(/\n/g, ' ')), 'the picture\'s path sent')
  assert.equal(b.of('getFile').at(-1)!.body.file_id, 'p1', 'the biggest size')
  b.message('', { reply: done.id, document: { file_id: 'doc', file_name: 'notes.txt', file_size: 8 } })
  await until(async () => /files\/[\w-]+\/\d+-\w+\/notes\.txt/.test((await rig.screen(tab.id)).replace(/\n/g, '')), 'the file\'s path sent')
  b.message('', { reply: done.id, document: { file_id: 'huge', file_name: 'x.bin', file_size: 21 << 20 } })
  await until(() => b.of('sendMessage').some(c => /Not sent: over 20 MB/.test(c.body.text)), 'too big')
})

test('P3: TELEGRAM_OK is the whole of what a chat can do: one Stop and a merge at Control; never Ship, archive, delete, settings, secrets, terminals, remote access', () => {
  assert.deepEqual(Object.keys(TELEGRAM_OK).sort(), ['aiMerge', 'aiQuestion', 'aiRelay', 'answer', 'botAskWait', 'branches', 'chatRead', 'chatSearch', 'diff', 'dndSet', 'prAct', 'screen', 'send', 'state', 'stopAll', 'voiceText', 'wsNew'])
  for (const m of ['longStop', 'input', 'run', 'ship', 'wsArchive', 'wsRm', 'settingsSet', 'secretGive', 'remoteStart', 'telegramSet', 'tabNew', 'turnRewind']) assert.ok(!Object.hasOwn(TELEGRAM_OK, m), m)
  assert.deepEqual([TELEGRAM_OK.wsNew, TELEGRAM_OK.branches, TELEGRAM_OK.stopAll, TELEGRAM_OK.prAct, TELEGRAM_OK.aiQuestion, TELEGRAM_OK.aiMerge, TELEGRAM_OK.aiRelay], ['control', 'control', 'control', 'control', 'answer', 'control', 'control']) // Laki AI's merge and the user's words: Control, as the merge
})

test("Control: /stop a turn; a green PR's Merge asked twice on its card; the gate lets only a merge and one tab's Stop through; Laki AI's laki_ask as buttons", async t => {
  const call = (id: string, name: string, args: object) => reply({ content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 9, state: 'OPEN', title: 'Fix the total', baseRefName: 'main', url: 'https://github.com/o/r/pull/9', headRefOid: 'aaa', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' }] }))
  const { ws, tab } = await claude(rig)
  await rig.rpc('projectSet', { id: (await rig.rpc('state')).projects[0].id, config: { pr: { land: true } } })
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.pr?.checks === 'pass', 'its PR green')
  const sent = () => b.of('sendMessage').length
  const ask = async (text: string) => {
    const n = sent()
    b.message(text)
    await until(() => sent() > n, `an answer to ${text}`)
    return b.of('sendMessage').at(-1)!
  }
  const cardOf = async () => {
    const n = sent()
    b.message(`/talk ${ws.id}`)
    return (await until(() => b.of('sendMessage').slice(n).find(c => c.body.reply_markup?.inline_keyboard), 'its card'))!
  }
  // at Answer: neither, and no buttons for them
  assert.match((await ask(`/stop ${ws.id}`)).body.text, /needs the Control level/)
  const card0 = await cardOf()
  assert.ok(!JSON.stringify(card0.body.reply_markup).includes('Merge'), 'no Merge at Answer')
  await rig.rpc('telegramSet', { level: 'control' })
  // /stop: the turn under way gets Esc
  await rig.rpc('input', { tab: tab.id, data: 'slow work\r' })
  await until(async () => (await rig.tab(ws.id))?.status === 'running', 'it works')
  assert.match((await ask(`/stop ${ws.id}`)).body.text, /^Stopped <b>claude<\/b>/)
  await until(async () => (await rig.tab(ws.id))?.status !== 'running', 'stopped')
  // M20: /stopall: how many run first; a wrong count stops nothing, that count every turn
  await rig.rpc('input', { tab: tab.id, data: 'slow again\r' })
  await until(async () => (await rig.tab(ws.id))?.status === 'running', 'it works again')
  assert.match((await ask('/stopall')).body.text, /^1 turn is running in all projects\. To stop them all: \/stopall 1$/)
  assert.match((await ask('/stopall 2')).body.text, /1 turn is running in all projects now, not 2: nothing stopped/)
  assert.equal((await rig.tab(ws.id))?.status, 'running')
  assert.match((await ask('/stopall 1')).body.text, /^Stopped 1 turn in all projects/)
  await until(async () => (await rig.tab(ws.id))?.status !== 'running', 'stopped by /stopall')
  // the card: Merge #9, then its confirm, then merged
  const card = await cardOf()
  const keys = card.body.reply_markup.inline_keyboard.flat()
  const m1 = keys.find((k: any) => k.text === '🔀 Merge #9')
  assert.ok(m1, 'Merge on a green PR')
  const merges = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('gh pr merge')).length
  b.tap(m1.callback_data)
  const confirm = (await until(() => b.of('editMessageText').find(c => /^Merge <b>#9<\/b> Fix the total into <code>main<\/code>\?/.test(c.body.text)), 'asked first'))!
  assert.equal(merges(), 0, 'nothing merged on the first tap')
  // an extension's merge gate holds it: said so, never "Merged"
  mkdirSync(join(rig.data, 'widgets', 'hold'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'hold', 'widget.json'), JSON.stringify({ name: 'Hold', actions: { check: { run: `echo '{"ok": false, "why": "deploy first"}'; exit 1`, gate: ['merge'] } } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'hold', on: true })
  const yes = confirm.body.reply_markup.inline_keyboard[0][0].callback_data
  b.tap(yes)
  await until(() => b.of('editMessageText').some(c => c.body.text === 'Not merged: Hold: deploy first'), 'held, said')
  assert.equal(merges(), 0)
  await rig.rpc('widgetSet', { id: 'hold', on: false })
  b.tap(yes)
  await until(() => b.of('editMessageText').some(c => /^Merged <b>#9<\/b>/.test(c.body.text)), 'merged')
  assert.equal(merges(), 1)
  const log = () => readFileSync(join(rig.data, 'telegram-log.jsonl'), 'utf8')
  assert.match(log(), /merged .*'s PR/)
  // 📺 Screen: in the card's place, ⬅ Back to the card (not to Projects), 🔄 Again
  const card2 = await cardOf()
  const scr = card2.body.reply_markup.inline_keyboard.flat().find((k: any) => k.text === '📺 Screen')
  const before = b.of('editMessageText').length
  b.tap(scr.callback_data) // the fake's taps are on message 1: its edit's text says which
  const shown = (await until(() => b.of('editMessageText').slice(before).find(c => c.body.text.includes('<pre>')), 'its screen in the card'))!
  const [back, again] = shown.body.reply_markup.inline_keyboard[0]
  assert.deepEqual([back.text, again.text, again.callback_data], ['⬅ Back', '🔄 Again', scr.callback_data])
  const edits = b.of('editMessageText').length
  b.tap(back.callback_data)
  const card3 = (await until(() => b.of('editMessageText').slice(edits).find(c => c.body.reply_markup?.inline_keyboard?.flat().some((k: any) => k.text === '📺 Screen')), 'the card again'))!
  assert.ok(!card3.body.text.includes('<pre>'))
  assert.equal(b.of('sendMessage').filter(c => c.body.text.includes('<pre>')).length, 0, 'no new message for the screen')
  // laki_ask: its question as buttons, a tap its answer; the next answer comes back
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  or.answers.push(call('q1', 'laki_ask', { question: 'Which **one**?', options: ['Red', 'Blue'] }), reply({ content: 'Blue it is.' })) // its turn ends with the question: no model call after it
  b.message('/ai pick a colour')
  const q = (await until(() => b.of('sendMessage').find(c => /^🤖 Which <b>one<\/b>\?/.test(c.body.text)), 'the question with buttons'))!
  assert.deepEqual(q.body.reply_markup.inline_keyboard.map((r: any) => r[0].text), ['Red', 'Blue'])
  b.tap(q.body.reply_markup.inline_keyboard[1][0].callback_data)
  await until(() => b.of('sendMessage').some(c => c.body.text === 'Blue it is.'), 'its next answer')
  assert.ok(b.of('editMessageText').some(c => /Picked: Blue/.test(c.body.text)), 'the question says what was picked')
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages), /Telegram, on their phone/, 'the pick keeps where you are')
  // U11: several on one card: one after another here, Skip under each, then one answer of them all
  or.answers.push(call('q2', 'laki_ask', { questions: [{ question: 'Which DB?', options: ['Postgres', 'SQLite'] }, { question: 'Port <x>?', options: ['3000', '8080'] }, { question: 'Docker?', options: ['Yes', 'No'] }] }), reply({ content: 'All set.' }))
  const hits = or.hits.length
  b.message('/ai set it up')
  const step = (n: number) => until(() => b.of('sendMessage').find(c => c.body.text.includes(`<i>${n} of 3</i>`)), `question ${n}`)
  const tapOn = async (n: number, label: string) => b.tap((await step(n))!.body.reply_markup.inline_keyboard.flat().find((k: any) => k.text === label).callback_data)
  const first = (await step(1))!
  assert.deepEqual(first.body.reply_markup.inline_keyboard.flat().map((k: any) => k.text), ['Postgres', 'SQLite', 'Skip'])
  assert.ok(!b.of('sendMessage').some(c => c.body.text.includes('2 of 3')), 'one at a time')
  await tapOn(1, 'SQLite')
  assert.match((await step(2))!.body.text, /Port &lt;x&gt;\?/)
  await tapOn(2, 'Skip')
  await step(3)
  assert.equal(or.hits.length, hits + 1, 'nothing goes before the last')
  await tapOn(3, 'Yes')
  await until(() => b.of('sendMessage').some(c => c.body.text === 'All set.'), 'its answer to them all')
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages.at(-1)), /1: B\. 2: skipped\. 3: A\./)
  assert.ok(b.of('editMessageText').some(c => /Picked: SQLite/.test(c.body.text)) && b.of('editMessageText').some(c => /<i>Skipped<\/i>/.test(c.body.text)))
})

test('Only when I ask (pushOff): nothing pushed on its own, commands still answer; the workspace you talk to still says its turn ended', async t => {
  const { b, rig } = await paired(t)
  await rig.rpc('telegramSet', { pushOff: true })
  assert.equal((await rig.rpc('state')).telegram?.pushOff, true)
  const { tab } = await claude(rig)
  const from = b.of('sendMessage').length // the pairing's hello before
  const pushes = () => b.of('sendMessage').slice(from).filter(c => /is done<\/b>|^<b>claude in .+ (needs you|waits|asks)/.test(c.body.text) || c.body.reply_markup?.inline_keyboard?.some((r: any) => r.some((k: any) => /^(1\. )?Yes/.test(k.text))))
  const tabNow = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await rig.rpc('send', { target: tab.id, text: 'menu' })
  await until(async () => (await tabNow())?.status === 'waiting', 'it waits')
  await sleep(500) // past LAKI_PUSH_WAIT_MS (0.15 s): a wait's push would have gone
  const n = b.of('sendMessage').length
  b.message('/status')
  await until(() => b.of('sendMessage').length > n, 'its answer')
  assert.match(b.of('sendMessage').at(-1)!.body.text, /Needs you · 1/, 'you look: it answers')
  await rig.rpc('answer', { tab: tab.id, n: 1 })
  await until(async () => (await tabNow())?.done, 'its turn ends')
  await sleep(300) // a done push goes at once
  assert.deepEqual(pushes().map(c => c.body.text), [], 'no ask, no done')
  // talk to it from the chat: its turn's end comes back
  b.message('hello')
  const where = (await until(() => b.of('sendMessage').find(c => /Where should this go/.test(c.body.text)), 'where to'))!
  b.tap(where.body.reply_markup.inline_keyboard.find((r: any) => r[0].text.startsWith('💬 '))[0].callback_data)
  await until(() => b.of('sendMessage').some(c => /is done<\/b>/.test(c.body.text)), 'the talked-to turn ends: said')
  // and its asks: you talk to it, so what it asks you comes
  await rig.rpc('input', { tab: tab.id, data: 'menu\r' })
  await until(() => b.of('sendMessage').some(c => /waiting for you<\/b>/.test(c.body.text) && c.body.reply_markup?.inline_keyboard?.length), "the talked-to agent's ask, with its buttons")
  // M33: a workflow's ask in that workspace too; one elsewhere: none
  await rig.rpc('flowSave', { id: 'pick', text: '# Pick\nruns in: here\n\n## start\ninput: task\nnext: q\n\n## q\nask: Ship {{task}}?\n- Yes → y\n- No → n\n\n## y\nend: success\n\n## n\nend: stopped\n' })
  const { workspaces } = await rig.rpc('state')
  const talked = workspaces.find((w: any) => w.id === tab.workspace)
  const other = await rig.rpc('wsNew', { project: talked.project, preset: 'none', name: 'elsewhere' })
  await rig.rpc('flowStart', { workflow: 'pick', project: talked.project, ws: other.id, task: 'the other' })
  await rig.rpc('flowStart', { workflow: 'pick', project: talked.project, ws: talked.id, task: 'this' })
  await until(() => b.of('sendMessage').some(c => c.body.text.includes('Ship this?')), "the talked-to workspace's workflow asks")
  assert.ok(!b.of('sendMessage').some(c => c.body.text.includes('Ship the other?')))
})

test("P3: commands: the level's menu for this chat; /status, /screen, /diff, /quiet at answer, titles only and Recording mode kept; /new only at control; limits; the log", async t => {
  const { b, rig } = await paired(t, { LAKI_TG_LIMITS: 'ws=1,send=2' })
  const menu = (await until(() => b.of('setMyCommands').at(-1), 'the menu'))!
  assert.deepEqual([menu.body.commands.map((c: any) => c.command), menu.body.scope], [['menu', 'status', 'screen', 'diff', 'find', 'talk', 'ai', 'quiet'], { type: 'chat', chat_id: ME }])
  const { ws, tab } = await claude(rig)
  await rig.rpc('send', { target: tab.id, text: 'menu' })
  const ask = (await until(() => b.of('sendMessage').find(c => c.body.reply_markup?.inline_keyboard?.length), 'the ask'))!
  const last = () => b.of('sendMessage').at(-1)!.body.text as string
  const sent = () => b.of('sendMessage').length
  const ask2 = async (text: string, o = {}) => {
    const n = sent()
    b.message(text, o)
    await until(() => sent() > n, `an answer to ${text}`)
    return last()
  }
  assert.match(await ask2('/status'), /<b>Needs you · 1<\/b>\n🟡 .+ · claude/)
  assert.match(await ask2('/screen', { reply: ask.id }), /^<b>claude<\/b> in <b>.+<\/b>\n<pre>[\s\S]*1\. Yes[\s\S]*<\/pre>$/)
  assert.match(await ask2('/screen'), /Which one\?/)
  assert.match(await ask2(`/diff ${ws.name ?? ws.id}`), /no changes|file/)
  assert.match(await ask2('/new laki fix it'), /needs the Control level/)
  assert.match(await ask2('/nope'), /^No \/nope\. \/menu: /)
  assert.match(await ask2('/quiet 2h'), /Do not disturb until/)
  assert.ok((await rig.rpc('state')).dnd?.until > Date.now() + 3600_000)
  assert.match(await ask2('/quiet off'), /is off/)
  assert.equal((await rig.rpc('state')).dnd, undefined)
  // titles only: nothing off a screen; Recording mode: a private workspace isn't named
  await rig.rpc('telegramSet', { detail: 'titles' })
  assert.match(await ask2('/screen', { reply: ask.id }), /Pushes say only which workspace/)
  assert.doesNotMatch(await ask2('/status'), /<code>/, 'no ask words with titles only')
  await rig.rpc('telegramSet', { detail: '' })
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.match(await ask2('/status'), /Nothing needs you/)
  assert.match(await ask2('/screen', { reply: ask.id }), /Which one\?/)
  await rig.rpc('settingsSet', { recording: false })
  // control: /new starts one (1 an hour here), and its menu has /new
  await rig.rpc('telegramSet', { level: 'control' })
  await until(() => b.of('setMyCommands').at(-1)!.body.commands.some((c: any) => c.command === 'new'), 'the menu with /new')
  const proj = (await rig.rpc('state')).projects[0]
  assert.match(await ask2(`/new ${proj.name} add a README`), /^Started <b>/)
  await until(async () => (await rig.rpc('state')).workspaces.length === 2, 'the new workspace')
  assert.match(await ask2(`/new ${proj.name} another`), /Not done: 1 new workspaces an hour from Telegram at most/)
  // messages: 2 a minute here (the reply that picked nothing counts too)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  const done = (await until(() => b.of('sendMessage').find(c => c.body.disable_notification), 'a done push'))!
  for (const w of ['one', 'two']) b.message(w, { reply: done.id })
  await until(async () => /answer: two/.test(await rig.screen(tab.id)), 'two sent')
  b.message('three', { reply: done.id })
  await until(() => b.of('sendMessage').some(c => /Not sent: 2 messages a minute from Telegram at most/.test(c.body.text)), 'the third refused')
  const did = await rig.rpc('telegramLog', { n: 50 })
  assert.ok(did.some((d: any) => /^paired with Ada$/.test(d.line)))
  assert.ok(did.some((d: any) => /^Do not disturb for 120 minutes$/.test(d.line)))
  assert.ok(did.some((d: any) => /^to .+ · claude: "one"$/.test(d.line)))
  assert.ok(did.some((d: any) => /^refused to .+: "three": 2 messages a minute/.test(d.line)))
  assert.ok(!JSON.stringify(did).includes('fake-secret'))
})

test("M36: /new --branch and the menu's On branch start on a local branch as it is; a taken one names its workspace; --branch later is the task's; none below Control", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  for (const x of ['fix/login', 'fix/other', 'fix/later']) execFileSync('git', ['-C', rig.repo, 'branch', x])
  await rig.rpc('wsNew', { project: p.id, preset: 'none', branch: 'fix/other', name: 'holder' })
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data: string }[]
  const said = async (text: string) => {
    const n = b.of('sendMessage').length
    b.message(text)
    return (await until(() => b.of('sendMessage').slice(n).find(c => !/ is done<\/b>| is waiting for you<\/b>/.test(c.body.text)), `an answer to ${text}`))! // never a push of one it started
  }
  const press = async (c: Call, label: RegExp) => {
    const n = b.of('editMessageText').length
    b.tap(keys(c).find(x => label.test(x.text))!.callback_data)
    return (await until(() => b.of('editMessageText')[n], `${label}'s view`))!
  }
  assert.ok(!keys(await press(await said('/menu'), /^📁 /)).some(k => /On branch/.test(k.text)), 'at Answer: no picker')
  await rig.rpc('telegramSet', { level: 'control' })
  // typed: the branch as it is, no new one; a phone's keyboard writes -- as a dash
  const on = async (x: string) => (await rig.rpc('state')).workspaces.filter((w: any) => w.branch === x)
  assert.match((await said(`/new ${p.name} \u2014branch fix/login make it work`)).body.text, /^Started <b>.+<\/b> in .+, on <code>fix\/login<\/code>\./)
  const [w] = await until(async () => (l => l.length && l)(await on('fix/login')), 'on its branch')
  assert.equal(w.id, 'login')
  assert.match((await said(`/new ${p.name} --branch fix/other again`)).body.text, /Not done: branch fix\/other is already checked out in workspace holder/)
  assert.match((await said(`/new ${p.name} --branch nope again`)).body.text, /Not done: no local branch nope/)
  assert.match((await said(`/new ${p.name} --branch fix/later`)).body.text, /^\/new &lt;project&gt; \[--branch/, 'no task: how')
  const later = (await said(`/new ${p.name} explain what git branch --branch fix/later does`)).body.text
  assert.match(later, /^Started <b>/)
  assert.doesNotMatch(later, /, on <code>/)
  assert.deepEqual(await on('fix/later'), [], "the task's words")
  // the menu's: those free only, a tap, then the next message is the task
  const picker = await press(await press(await said('/menu'), /^📁 /), /On branch/)
  assert.deepEqual(keys(picker).filter(k => k.text.startsWith('🌿')).map(k => k.text), ['🌿 fix/later'])
  b.tap(keys(picker).find(k => k.text === '🌿 fix/later')!.callback_data)
  await until(() => b.of('sendMessage').some(c => /^Send the task for .+, on <code>fix\/later<\/code>/.test(c.body.text)), 'asks for the task')
  assert.match((await said('finish it')).body.text, /^Started <b>.+, on <code>fix\/later<\/code>/)
  assert.equal((await on('fix/later')).length, 1)
})

test("M41: On branch lists the branches by their last commit, a page at a time", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const names = Array.from({ length: 10 }, (_, i) => `b${i}`)
  const day = (d: number) => `2026-01-${String(d).padStart(2, '0')}T10:00:00Z`
  const at = (x: string, d: number) => {
    const tree = execFileSync('git', ['-C', rig.repo, 'rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim()
    const sha = execFileSync('git', ['-C', rig.repo, 'commit-tree', tree, '-m', x], { encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_AUTHOR_DATE: day(d), GIT_COMMITTER_DATE: day(d) } }).trim()
    execFileSync('git', ['-C', rig.repo, 'branch', x, sha])
  }
  for (const [i, x] of names.entries()) at(x, i + 1)
  at('zz/newest', 28)
  await rig.rpc('telegramSet', { level: 'control' })
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data: string }[]
  const press = async (c: Call, label: RegExp) => {
    const n = b.of('editMessageText').length
    b.tap(keys(c).find(x => label.test(x.text))!.callback_data)
    return (await until(() => b.of('editMessageText')[n], `${label}'s view`))!
  }
  const n = b.of('sendMessage').length
  b.message('/menu')
  const menu = (await until(() => b.of('sendMessage')[n], 'the menu'))!
  const list = (c: Call) => keys(c).flatMap(k => (k.text.startsWith('🌿') ? [k.text.slice(3)] : []))
  const first = await press(await press(menu, /^📁 /), /On branch/)
  assert.deepEqual(list(first), ['zz/newest', 'b9', 'b8', 'b7', 'b6', 'b5', 'b4', 'b3'])
  assert.ok(keys(first).some(k => k.text === '1/2'))
  const second = await press(first, /^▶$/)
  assert.deepEqual(list(second), ['b2', 'b1', 'b0'])
  assert.deepEqual(list(await press(second, /^◀$/))[0], 'zz/newest')
  assert.deepEqual((await rig.rpc('branches', { project: p.id })).branches.slice(1, 3), ['zz/newest', 'b9'], "main's own commit is the newest")
})

test("P4: a topic per workspace: needs the bot's topics; its pushes in it, plain words there to its agent, gone with the workspace", async t => {
  const { b, rig } = await paired(t, {}, { topics: true })
  await rig.rpc('telegramSet', { topics: true })
  const { ws, tab } = await claude(rig)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  const made = (await until(() => b.of('createForumTopic').at(-1), 'its topic'))!
  assert.equal(made.body.name, ws.name ?? ws.id)
  const done = (await until(() => b.of('sendMessage').find(c => c.body.disable_notification), 'the done push'))!
  const thread = done.body.message_thread_id
  assert.ok(thread > 500, 'in its topic')
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  await until(() => b.of('sendMessage').filter(c => c.body.disable_notification).length === 2, 'a second push')
  assert.equal(b.of('createForumTopic').length, 1, 'one topic, however many pushes')
  assert.equal(b.of('sendMessage').filter(c => c.body.disable_notification)[1].body.message_thread_id, thread)
  // its topic deleted in Telegram: a new one, the push in it
  b.gone.add(thread)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  await until(() => b.of('createForumTopic').length === 2, 'a new topic')
  const pushes = () => b.of('sendMessage').filter(c => c.body.disable_notification && c.id) // sent (a refused one has no id)
  const again = (await until(() => (pushes().length === 3 ? pushes()[2] : undefined), 'the push in the new topic'))!
  assert.ok(again.body.message_thread_id > thread)
  b.gone.clear()
  b.message('words in the topic', { thread: again.body.message_thread_id })
  await until(async () => /answer: words in the topic/.test(await rig.screen(tab.id)), 'to its agent, no reply needed')
  const now = again.body.message_thread_id
  b.message('/screen', { thread: now })
  await until(() => b.of('sendMessage').some(c => c.body.message_thread_id === now && /^<b>claude<\/b> in .*<pre>/s.test(c.body.text)), 'its screen, in its topic')
  await rig.rpc('wsRm', { id: ws.id })
  await until(() => b.of('deleteForumTopic').some(c => c.body.message_thread_id === now), 'the topic gone with it')
})

test("P4: topics refused until the bot has them; Telegram refusing one turns them off with a notice", async t => {
  const { b, rig } = await paired(t, {}, { noTopics: true })
  await assert.rejects(rig.rpc('telegramSet', { topics: true }), /turn topics on for @laki_test_bot in @BotFather first/)
  await rig.stop()
  const sp = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(sp, 'utf8'))
  Object.assign(st.telegram, { topics: true, bot: { ...st.telegram.bot, topics: true } }) // on, as if BotFather's were
  writeFileSync(sp, JSON.stringify(st))
  await rig.start()
  const { tab } = await claude(rig)
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  await until(async () => (await rig.rpc('state')).telegram.topics === false, 'topics off')
  assert.match((await rig.rpc('state')).telegram.notice, /Topics are off: Telegram didn't make one/)
  await until(() => b.of('sendMessage').some(c => c.body.disable_notification && !c.body.message_thread_id), 'the push in the chat anyway')
})

test("Markdown to Telegram's HTML: code, bold, italic, links, lists, quotes, headings; escaped elsewhere; snake_case and URLs left alone", () => {
  assert.equal(mdToTg('# Done\nFixed **cart** in `src/a_b.js` (a < b && c).'), '<b>Done</b>\nFixed <b>cart</b> in <code>src/a_b.js</code> (a &lt; b &amp;&amp; c).')
  assert.equal(mdToTg('- one *thing*\n- [PR](https://x.io/p?a=1&b=2)'), '• one <i>thing</i>\n• <a href="https://x.io/p?a=1&amp;b=2">PR</a>')
  assert.equal(mdToTg('> quoted _here_\n> more'), '<blockquote>quoted <i>here</i>\nmore</blockquote>')
  assert.equal(mdToTg('```ts\nconst x = a<b\n```'), '<pre><code class="language-ts">const x = a&lt;b</code></pre>')
  assert.equal(mdToTg('snake_case_name, 2*3*4, https://x.io/a/_b_/c'), 'snake_case_name, 2*3*4, https://x.io/a/_b_/c')
  // a push: the agent's words as Markdown; one with code isn't folded (a blockquote can't hold it)
  const p = { event: 'done', workspace: 'w', tab: 't', agent: 'claude', question: '**Ready**: run `npm test`' } as const
  assert.equal(tgHtml(p), '<b>claude in w is done</b>\n<b>Ready</b>: run <code>npm test</code>')
  assert.doesNotMatch(tgHtml({ ...p, question: `${'x'.repeat(400)}\n\`\`\`\ncode\n\`\`\`` }), /blockquote/)
})

test("a screen for a phone: no rule lines, trailing spaces or runs of blank lines; a workspace never named, as words", () => {
  assert.equal(tgScreen('\n╭────────╮\n│ > hi   │   \n╰────────╯\n\n\n\n● done  \n───────────\n? for shortcuts\n\n'), '│ > hi   │\n\n● done\n? for shortcuts')
  assert.equal(tgScreen('\n   ● Ran 2\n     done'), '   ● Ran 2\n     done') // the first line's indent kept
  assert.equal(wsWords({ id: 'do-we-need-to' }), 'do we need to')
  assert.equal(wsWords({ id: 'do-we-need-to', name: 'аналіз' }), 'аналіз')
  assert.equal(wsWords({ id: 'ws-k3x9' }), 'ws-k3x9') // made with no prompt: its id
  assert.equal(wsWords({ id: 'pr-14810', pr: { number: 14810, title: 'Fix the cart' } }), 'Fix the cart')
})

test('buttons: /menu › a project › a workspace (⬆ ⬇ ⬅); Talk here; where to?; a new task; a voice note heard', async t => {
  const or = await openrouter(t, [{ text: ' fix the flaky test ' }])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url, LAKI_FFMPEG: '/nonexistent-ffmpeg' })
  await rig.rpc('telegramSet', { level: 'control' })
  await rig.rpc('aiKey', { key: 'sk-or-v1-voice' }) // Settings › Voice's cloud: OpenRouter's key
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  const t1 = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(one.id)), 'one up')
  const t2 = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(two.id)), 'two up')
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data: string }[]
  const press = async (c: Call, label: RegExp) => {
    const k = keys(c).find(x => label.test(x.text))
    assert.ok(k, `${label} in ${keys(c).map(x => x.text).join(' | ')}`)
    const n = b.of('editMessageText').length
    b.tap(k.callback_data)
    return (await until(() => b.of('editMessageText')[n], `${label}'s view`))!
  }
  b.message('/menu')
  const menu = (await until(() => b.of('sendMessage').find(c => /<b>Projects<\/b>/.test(c.body.text)), 'the menu'))!
  const proj = await press(menu, /^📁 /)
  assert.deepEqual(keys(proj).filter(k => k.callback_data.startsWith('nav:w:')).map(k => k.text.replace(/^\S+ /, '')), ['one', 'two'])
  const card1 = await press(proj, /one$/)
  assert.match(card1.body.text, /^<b>one<\/b> in /)
  const card2 = await press(card1, /⬇ Next/)
  assert.match(card2.body.text, /^<b>two<\/b>/)
  const back = await press(await press(card2, /⬆ Previous/), /^⬅ /)
  assert.ok(keys(back).some(k => k.text === '➕ New task'), 'Control: a new task')
  // Talk here: plain words go to its agent
  await press(await press(back, /one$/), /Talk here/)
  b.message('please add tests')
  await until(async () => /please add tests/.test(await rig.screen(t1.id)), 'to one, no reply needed')
  // a voice note: heard (ogg as it came: no ffmpeg), shown back, then to the same agent
  b.message('', { voice: { file_id: 'voice', duration: 2, mime_type: 'audio/ogg' } })
  await until(async () => /fix the flaky test/.test(await rig.screen(t1.id)), 'the voice note to one')
  assert.equal(or.hits[0].body.input_audio.format, 'ogg')
  assert.ok(b.of('sendMessage').some(c => c.body.text === '🎙 <i>fix the flaky test</i>'))
  // nowhere to go: where to? its button sends it, and talks there from then on
  b.message('/talk off')
  await until(() => b.of('sendMessage').some(c => /go nowhere now/.test(c.body.text)), 'talk off')
  b.message('check the logs')
  const where = (await until(() => b.of('sendMessage').find(c => /Where should this go/.test(c.body.text)), 'where to'))!
  b.tap(keys(where).find(k => k.text === '💬 two')!.callback_data)
  await until(async () => /check the logs/.test(await rig.screen(t2.id)), 'to two by its button')
  assert.equal((await rig.rpc('state')).telegram.focus, two.id)
  // ➕ New task: the next message is its task, a workspace started and talked to
  const before = (await rig.rpc('state')).workspaces.length
  b.tap(keys(back).find(k => k.text === '➕ New task')!.callback_data)
  await until(() => b.of('sendMessage').some(c => /Send the task for/.test(c.body.text)), 'asks for the task')
  b.message('build a login page like this', { photo: [{ file_id: 'p1', file_size: 7 }] }) // a screenshot with its words
  await until(() => b.of('sendMessage').some(c => /^Started <b>/.test(c.body.text)), 'started')
  const v = await rig.rpc('state')
  assert.equal(v.workspaces.length, before + 1)
  assert.equal(v.telegram.focus, v.workspaces.at(-1).id)
  const made = v.tabs.find((x: any) => x.workspace === v.workspaces.at(-1).id && x.kind === 'agent')
  await until(async () => /build a login page like this .*images\/[\w-]+\/\d+-\w+\.jpg/s.test((await rig.screen(made.id)).replace(/\n/g, ' ')), "the task and its picture's path in the new agent's prompt")
})

test('🤖 Laki AI from the chat: its tools only what the chat may do, its answer as HTML, a photo as its picture; not with a CLI backend or Titles only', async t => {
  const call = (id: string, name: string, args: object) => reply({ content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('telegramSet', { level: 'control' })
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const before = (await rig.rpc('state')).workspaces.length
  b.message('/ai')
  await until(() => b.of('sendMessage').some(c => /Laki AI<\/b>: ask it anything/.test(c.body.text)), 'the hello')
  assert.equal((await rig.rpc('state')).telegram.focus, '@ai')
  // a workspace started through its tool (at Control); an archive refused (not the chat's), said to the model
  or.answers.push(
    call('c1', 'laki_new_workspace', { project: p.id, prompt: 'build a login page', name: 'login' }),
    call('c2', 'laki_archive', { id: 'nope' }), // its ask (aiQuestion) isn't the chat's
    reply({ content: '**Started** `login`: it builds the page.' }),
  )
  b.message('start a task to build a login page')
  await until(() => b.of('sendMessage').some(c => c.body.text === '<b>Started</b> <code>login</code>: it builds the page.'), 'its answer as HTML')
  assert.ok(b.of('sendChatAction').length, 'typing… while it works')
  assert.equal((await rig.rpc('state')).workspaces.length, before + 1)
  assert.match(JSON.stringify(or.hits[2].body.messages), /not from Telegram/, "the archive refused, and the model told")
  assert.match(JSON.stringify(or.hits[0].body.messages), /Telegram, on their phone/, 'it knows where you are')
  assert.equal((await rig.rpc('aiState', {})).chat.find((x: any) => x.role === 'user')?.text, 'start a task to build a login page', "the AI page's chat has it")
  // a photo goes as its picture
  or.answers.push(reply({ content: 'A tiny JPEG.' }))
  b.message('what is this?', { photo: [{ file_id: 'p1', file_size: 7 }] })
  await until(() => b.of('sendMessage').some(c => c.body.text === 'A tiny JPEG.'), 'about the photo')
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages.at(-1)), /image_url/)
  // Recording mode: a private workspace stays out of it, though its id is known
  const priv = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'secret' })
  await until(async () => (await rig.tab(priv.id))?.status === 'idle', 'secret up')
  await rig.rpc('wsSet', { id: priv.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  or.answers.push(call('c3', 'laki_screen', { target: priv.id }), reply({ content: 'Hidden.' }))
  b.message('show its screen')
  await until(() => b.of('sendMessage').some(c => c.body.text === 'Hidden.'), 'answered')
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages), /hidden from Telegram/)
  await rig.rpc('settingsSet', { recording: false })
  // Notify: nothing is read, but a pairing code's poll: then a menu's button answers nothing
  await rig.rpc('telegramSet', { level: 'notify' })
  await rig.rpc('telegramPair')
  b.tap('nav:a')
  await until(() => b.of('answerCallbackQuery').some(c => /pushes only/.test(c.body.text ?? '')), 'a tap refused')
  await rig.rpc('telegramSet', { level: 'control' })
  // Titles only, or a CLI backend: refused before anything goes
  const n = or.hits.length
  await rig.rpc('telegramSet', { detail: 'titles' })
  b.message('and now?')
  await until(() => b.of('sendMessage').some(c => /Pushes say only which workspace/.test(c.body.text)), 'titles only')
  await rig.rpc('telegramSet', { detail: 'full' })
  // every CLI backend (claude -p, codex exec, Grok, Antigravity, OpenCode) needs Full access, the refusal naming it
  for (const backend of ['claude', 'codex', 'grok', 'gemini', 'opencode'] as const) {
    await rig.rpc('settingsSet', { ai: { backend } })
    b.message('and now?')
    await until(() => b.of('sendMessage').some(c => c.body.text?.includes(`Laki AI on ${AI_BACKENDS[backend]} doesn't answer from Telegram: Settings › AI › From Telegram`)), `${backend}: refused`)
  }
  assert.equal(or.hits.length, n, 'nothing asked')
  // with Full access: as on the Mac (Grok over ACP)
  await rig.rpc('settingsSet', { ai: { backend: 'grok' }, tgAi: 'mac' })
  b.message('hello from the phone')
  await until(() => b.of('sendMessage').some(c => /answer: [\s\S]*hello from the phone/.test(c.body.text ?? '')), 'full access: Grok answers')
  b.message('/talk off')
  await until(async () => !(await rig.rpc('state')).telegram.focus, 'stopped')
})

// /find: chatSearch's hits, 5 a page, each its workspace, date, agent and the words with the match bold; Show more: the
// lines around it; titles only: names and dates alone
test('/find searches the chats: hits with the match bold, the next page, Show more around a hit; none; titles only', async t => {
  const { b, rig } = await paired(t)
  const { ws, tab } = await claude(rig)
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const at = (s: number) => new Date(Date.UTC(2026, 10, 1, 9, 0, s)).toISOString()
  const line = (o: object) => JSON.stringify(o) + '\n'
  writeFileSync(join(dir, 'chat-f.jsonl'), line({ type: 'user', uuid: 'u1', timestamp: at(0), message: { content: 'Find the <cart> bug' } }) + Array.from({ length: 7 }, (_, i) => line({ type: 'assistant', uuid: `n${i}`, timestamp: at(10 + i), message: { content: [{ type: 'text', text: `The needle number ${i}\nsecond line ${i}` }] } })).join(''))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-f' } })
  await until(async () => (await rig.tab(ws.id))?.resumeId === 'chat-f', 'its chat')
  const sent = () => b.of('sendMessage').length
  const ask = async (text: string) => {
    const n = sent()
    b.message(text)
    await until(() => sent() > n, `an answer to ${text}`)
    return b.of('sendMessage').at(-1)!.body
  }
  const one = await ask('/find  NEEDLE ')
  const name = wsWords(ws)
  assert.match(one.text, new RegExp(`^1\\. <b>${name}</b> · .+ · claude\n…?The <b>needle</b> number 6 second line 6`))
  assert.equal(one.text.split('\n\n').length, 5, '5 a page')
  assert.match(one.text, /\nMore: \/find needle 2$/)
  assert.deepEqual(one.reply_markup.inline_keyboard.map((r: any) => r[0].text), ['1. Show more', '2. Show more', '3. Show more', '4. Show more', '5. Show more'])
  const two = await ask('/find needle 2')
  assert.match(two.text, /^6\. <b>/)
  assert.match(two.text, /needle<\/b> number 0/)
  assert.doesNotMatch(two.text, /More:/)
  // Show more: its lines around the hit, who said each, the match bold
  const n = sent()
  b.tap(one.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => sent() > n, 'Show more')
  const more = b.of('sendMessage').at(-1)!.body.text as string
  assert.match(more, /^<b>claude<\/b> in <b>.+<\/b>\n/)
  assert.match(more, /The <b>needle<\/b> number 6\nsecond line 6/)
  assert.match(more, /\nThe needle number 3\nsecond line 3\n/, 'the lines before it, the match bold only on its own')
  assert.match(await ask('/find nowhere said').then(x => x.text), /^No chat says “nowhere said”\.$/)
  assert.match(await ask('/find &lt;cart').then(x => x.text), /^No chat says/, 'its words escaped, not a tag')
  assert.match(await ask('/find').then(x => x.text), /^Find what\?/)
  // titles only: workspaces and dates, no words, no buttons
  await rig.rpc('telegramSet', { detail: 'titles' })
  const t3 = await ask('/find needle')
  assert.match(t3.text, new RegExp(`^1\\. <b>${name}</b> · [^\n]+\n2\\. `))
  assert.doesNotMatch(t3.text, /number|claude/, 'no chat words, no agent')
  assert.equal(t3.reply_markup, undefined)
})

// 3.7: a bot by name from the chat ("Name: task", "@Name task"): its answer back, marked with its name, its question's
// buttons answered in its chat; /bots lists them; one on a CLI backend answers only with From Telegram's full access
test('bots by name from Telegram: Name: task and @Name; /bots; its question as buttons; a CLI bot needs full access', async t => {
  const call = (id: string, name: string, args: object) => reply({ content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  await rig.rpc('settingsSet', { bots: true })
  const helper = await rig.rpc('botAdd', { name: 'Helper Bot' })
  await rig.rpc('botAdd', { name: 'Coder' })
  b.message('/bots')
  const list = (await until(() => b.of('sendMessage').find(c => /^<b>Bots<\/b> · 2/.test(c.body.text)), 'the list'))!
  assert.match(list.body.text, /🟢 <b>Helper Bot<\/b>: idle/)
  or.answers.push(reply({ content: 'Two PRs open.' }))
  b.message('Helper Bot: check my PRs')
  await until(() => b.of('sendMessage').some(c => c.body.text === '🤖 <b>Helper Bot</b>: Two PRs open.'), 'its answer, its name on it')
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${helper.id}` })).chat
  assert.match((await chat()).find((m: any) => m.role === 'user').text, /^check my PRs$/)
  assert.match(lastUserOf(or.hits.at(-1)), /^\[This is not the user's message: it is from Telegram, below its Control level\.\]\ncheck my PRs\n/)
  // @Name, its question as buttons; a tap answers in its chat
  or.answers.push(call('q1', 'laki_ask', { question: 'Which repo?', options: ['api', 'web'] }), reply({ content: 'web it is.' }))
  b.message('@Helper_Bot look at one')
  const q = (await until(() => b.of('sendMessage').find(c => /^🤖 Which repo\?/.test(c.body.text)), 'its question'))!
  // M50: /status and /bots say it asks; its question with titles only: not
  const says = async (text: string, re: RegExp) => ((n: number) => (b.message(text), until(() => b.of('sendMessage').slice(n).map(c => String(c.body.text)).find(x => re.test(x)), text)))(b.of('sendMessage').length) as Promise<string>
  assert.match(await says('/status', /Bots that ask/), /<b>Bots that ask · 1<\/b>\n🟡 Helper Bot: Which repo\?/)
  assert.match(await says('/bots', /<b>Bots<\/b> · 2/), /🟡 <b>Helper Bot<\/b>: asks you( · ~?\$[\d.]+ today)?\n🟢 <b>Coder<\/b>: idle/)
  await rig.rpc('telegramSet', { detail: 'titles' })
  assert.match(await says('/status', /Bots that ask/), /🟡 Helper Bot(\n|$)/, 'titles only: its name alone')
  await rig.rpc('telegramSet', { detail: 'full' })
  await rig.rpc('projectSet', { id: (await rig.rpc('projectAdd', { path: rig.repo })).id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.match(await says('/status', /Bots that ask/), /🟡 Helper Bot(\n|$)/, 'it may be about the private project: its name alone')
  await rig.rpc('settingsSet', { recording: false })
  b.tap(q.body.reply_markup.inline_keyboard[1][0].callback_data)
  await until(() => b.of('sendMessage').some(c => c.body.text === '🤖 <b>Helper Bot</b>: web it is.'), 'its next answer')
  assert.equal((await chat()).at(-1).text, 'web it is.')
  // a secret: never passed on (4.2)
  b.message('Helper Bot: use ghp_fakeTelegramToken1234567890abcdefABCD')
  await until(() => b.of('sendMessage').some(c => /^Helper Bot: a secret in it \(GitHub token\): it never goes to Helper Bot\. Add it in Laki's window/.test(c.body.text)), 'not passed on')
  assert.ok(!JSON.stringify(or.hits).includes('ghp_fakeTelegramToken'), 'to no model')
  // a CLI's: refused with the setting named
  await rig.rpc('botSet', { id: helper.id, backend: 'claude' })
  b.message('Helper Bot: again')
  await until(() => b.of('sendMessage').some(c => /^Helper Bot: Helper Bot runs on claude -p: from Telegram only with Settings › AI › From Telegram/.test(c.body.text)), 'why not')
})
const lastUserOf = (hit: any) => (m => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join('')))(hit.body.messages.findLast((m: any) => m.role === 'user'))

// M6: a run's question answered from Telegram when its words are harmless (shared/workflow.ts safeFlowButtons, quickWait)
test('M6: safeFlowButtons, quickWait: an Ask you or a breakpoint with no word that ships, sends or deletes, and nowhere straight to such an action; never a confirm', () => {
  const ask = (options: string[], question = 'Which one?') => safeFlowButtons({ kind: 'ask', question, options })
  assert.ok(ask(['Blue', 'Green']))
  for (const bad of ['Ship it', 'Approve', 'merge now', 'Archive', 'Delete it', 'Push', 'Resend']) assert.ok(!ask(['No', bad]), bad)
  assert.ok(!ask(['Yes', 'No'], 'Merge the PR?'), "the question's words too")
  for (const kind of ['confirm', 'stuck', 'decide', 'agent-ask', 'sim', 'hold']) assert.ok(!safeFlowButtons({ kind, question: 'Go on?', options: ['Yes', 'No'] }), kind)
  assert.ok(safeFlowButtons({ kind: 'hold', brk: 'step' }))
  const flow = parseFlow('# F\n\n## start\nnext: q\n\n## q\nask: Ready?\n- Yes → go\n- No → n\n\n## go\naction: ship\nok: n\nerror: n\n\n## n\nend: stopped\n').workflow
  const run = (cur: string, wait: object) => quickWait({ flow, cur, wait } as any)
  assert.ok(!run('q', { kind: 'ask', question: 'Ready?', options: ['Yes', 'No'] }), 'Yes goes to a ship block')
  assert.ok(!run('go', { kind: 'hold', brk: 'breakpoint' }), 'parked before it')
  assert.ok(run('n', { kind: 'hold', brk: 'breakpoint' }))
  // the same inside a for-each, and in a called workflow (its blocks aren't known here)
  const inside = (body: string) => quickWait({ flow: parseFlow(`# F\n\n## start\nnext: q\n\n## q\nask: Ready?\n- Yes → go\n- No → n\n\n## go\n${body}\nok: n\nfail: n\n\n## n\nend: stopped\n`).workflow, cur: 'q', wait: { kind: 'ask', question: 'Ready?', options: ['Yes', 'No'] } } as any)
  assert.ok(!inside('each: {{steps.x.output}}\n\n  ## s\n  action: ship\n  confirm: each\n'), 'a for-each that ships')
  assert.ok(inside('each: {{steps.x.output}}\n\n  ## s\n  run: ls\n'), 'a for-each that lists')
  assert.ok(!inside('workflow: other'), 'a called workflow')
})
test("M6: a run's harmless question has buttons in Telegram, a tap answers it once; a confirm, or one that says ship, is text; /status lists both", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const flow = (id: string, q: string, yes = 'Blue') => rig.rpc('flowSave', { id, text: `# ${id}\nruns in: main\n\n## start\ninput: none\nnext: q\n\n## q\nask: ${q}\n- ${yes} → y\n- No → n\n\n## y\nend: success\n\n## n\nend: stopped\n` })
  await flow('color', 'Which color?')
  await flow('ship', 'Ready?', 'Ship it')
  await rig.rpc('flowSave', { id: 'conf', text: '# conf\nruns in: main\n\n## start\ninput: none\nnext: a\n\n## a\naction: archive\nok: n\nerror: n\n\n## n\nend: stopped\n' })
  const status = async (id: string) => (await rig.rpc('flowGet', { id })).status
  const pushOf = (name: string) => until(() => b.of('sendMessage').find(c => String(c.body.text).includes(`Workflow ${name}`)), `${name}'s push`)
  const run = await rig.rpc('flowStart', { workflow: 'color', project: p.id })
  const push = (await pushOf('color'))!
  const keys = push.body.reply_markup.inline_keyboard.flat()
  assert.match(keys[0].text, /Blue/)
  b.tap(keys[0].callback_data, { from: 99 }) // not yours
  b.tap(keys[0].callback_data)
  await until(async () => (await status(run.id)) === 'done', 'the tap picked Blue')
  assert.equal((await rig.rpc('flowGet', { id: run.id })).vars.answer, 'Blue')
  await until(() => b.of('editMessageText').some(c => /Picked: Blue/.test(c.body.text)), 'its message says so')

  // none on a risky one or a confirm, and a tap made up for it does nothing
  const ship = await rig.rpc('flowStart', { workflow: 'ship', project: p.id })
  const conf = await rig.rpc('flowStart', { workflow: 'conf', project: p.id })
  for (const name of ['ship', 'conf']) assert.equal((await pushOf(name))!.body.reply_markup?.inline_keyboard?.length ?? 0, 0, name)
  await assert.rejects(rig.rpc('flowAnswer', { id: ship.id, n: 0, q: 'Which color?' }), /asks something else now/) // M9: a row drawn for an earlier question
  assert.deepEqual([await status(ship.id), await status(conf.id)], ['waiting', 'waiting'])
  const n = b.of('sendMessage').length
  b.message('/status')
  const said = await until(() => b.of('sendMessage').slice(n).map(c => String(c.body.text)).find(x => /Workflows that ask/.test(x)), '/status')
  assert.match(said!, /<b>Workflows that ask · 2<\/b>/)
  assert.match(said!, /🟡 ship: Ready\?/)
  assert.match(said!, /🟡 conf: /)
})

// M7: a done turn's push says its riskiest changed line, masked, when there is one
test("M7: a turn that changed src/auth.ts: its push has one line of it, secrets masked; a harmless turn's as before", async t => {
  const { b, rig } = await paired(t)
  const { ws, tab } = await claude(rig)
  const turn = async (n: number, write: () => void) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: `task ${n}` } })
    await sleep(600) // its start's tree kept
    write()
    await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: `Done ${n}.` } })
    return String((await until(() => b.of('sendMessage').find(c => String(c.body.text).includes(`Done ${n}.`)), `turn ${n}'s push`, 15000))!.body.text)
  }
  mkdirSync(join(ws.path, 'src'), { recursive: true })
  const bad = await turn(1, () => writeFileSync(join(ws.path, 'src', 'auth.ts'), `export const ok = (t: string) => t === 'ghp_${'a1B2'.repeat(9)}' // admin token\n`))
  assert.match(bad, /auth · src\/auth\.ts: \+ ?export const ok/)
  assert.doesNotMatch(bad, /a1B2a1B2/, 'its token masked')
  assert.equal(bad.split('\n').filter(l => /auth · src/.test(l)).length, 1)
  const fine = await turn(2, () => writeFileSync(join(ws.path, 'notes.md'), 'hello\n'))
  assert.doesNotMatch(fine, / · notes\.md|auth · /)
})

test("M12, M14: a held turn's Keep from Telegram, its done push only then, Undo the Mac's; words in reply to an ask are its no, with why; a yes, or a command, isn't", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const of = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await rig.rpc('telegramSet', { done: true })
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'] })
  const turn = async (name: string) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
    await sleep(300)
    writeFileSync(join(ws.path, 'clean.ts'), `db.run('DROP TABLE ${name}', 'ghp_${'a'.repeat(36)}')\n`)
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Cleaned.' } })
  }
  const sent = (re: RegExp) => b.of('sendMessage').filter(c => re.test(c.body.text))
  await turn('users')
  const held = (await until(() => sent(/a finished turn is held/)[0], 'its push'))!
  assert.match(held.body.text, /^<b>cart: a finished turn is held\. Keep it\?<\/b>\n[^]*DROP TABLE · clean\.ts[^]*\n<i>Undo in Laki on your Mac\.<\/i>$/)
  assert.ok(!held.body.text.includes('ghp_a'), 'masked')
  assert.deepEqual(held.body.reply_markup.inline_keyboard.map((r: any) => r.map((x: any) => x.text)), [['1. Keep']])
  await sleep(500)
  assert.equal(sent(/is done/).length, 0, 'not told as done')
  // a made-up second choice, and the words: refused, still held
  const nonce = held.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0]
  b.tap(`${nonce}:2`)
  await until(() => b.of('answerCallbackQuery').some(c => c.body.text === 'Undo in Laki on your Mac'), 'refused')
  b.message('undo', { reply: held.id })
  await until(() => sent(/^Undo in Laki on your Mac$/)[0], 'refused in words too')
  assert.ok((await of()).riskHeld)
  b.tap(`${nonce}:1`)
  await until(async () => !(await of()).riskHeld, 'kept')
  await until(() => sent(/is done/)[0], 'its done push, now')
  assert.match((await until(() => b.of('editMessageText').find(c => c.body.message_id === held.id), 'its message edited'))!.body.text, /<i>Kept<\/i>$/)
  // kept in words; kept on the Mac: its message says it moved on
  await turn('carts')
  const two = (await until(() => sent(/a finished turn is held/)[1], 'again'))!
  b.message('Keep', { reply: two.id })
  await until(async () => !(await of()).riskHeld, 'kept by a word')
  await rig.rpc('settingsSet', { riskHold: [] })

  // an ask: a reply's words
  const ask = async (what: string) => {
    const n = sent(/waiting for you/).length
    await rig.rpc('send', { target: tab.id, text: what })
    return (await until(() => sent(/waiting for you/)[n], `${what}: its push`))!
  }
  const one = await ask('perm bash :: npm run build')
  assert.match(one.body.text, /\n<i>Or reply with words: a no, and why\.<\/i>$/)
  b.message('yes', { reply: one.id }) // its choice, as before
  await until(async () => (await of()).status !== 'waiting', 'answered')
  await until(async () => (await of()).status === 'idle', 'idle')
  const next = await ask('perm bash :: npm test')
  b.message('ok', { reply: next.id })
  await until(() => sent(/^In Laki's queue: /)[0], 'a yes of another kind says nothing')
  b.message('так, давай', { reply: next.id })
  await until(() => sent(/^In Laki's queue: /)[1], 'nor one in Ukrainian')
  assert.equal((await of()).status, 'waiting')
  for (const [bad, why] of [['!rm -rf /tmp/x', /a command/], ['x'.repeat(501), /500 characters at most/]] as const) {
    b.message(bad, { reply: next.id })
    await until(() => sent(why)[0], `refused: ${why}`)
  }
  assert.equal((await of()).status, 'waiting')
  b.message('use vitest, not jest', { reply: next.id })
  await until(async () => /use vitest, not jest/.test(await rig.screen(tab.id)), 'its agent has the words')
  assert.match((await until(() => b.of('editMessageText').find(c => c.body.message_id === next.id), 'edited'))!.body.text, /Picked: No[^]*use vitest/)
})

test("laki phone send: a JPEG as a photo, a PNG sharp as a document (M18; --as picks), one Telegram won't take and a PDF as documents, in the workspace's topic; a reply goes to its agent; by the rules for pushes", async t => {
  const { b, rig } = await paired(t, {}, { topics: true })
  await rig.rpc('telegramSet', { topics: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.path && x.storage)), 'its folders')
  const tab = await until(() => rig.tab(w.id), 'its agent')
  mkdirSync(join(me.storage, 'screenshots'), { recursive: true })
  const at = (name: string, data: string | Buffer) => (writeFileSync(join(me.storage, name), data), join(me.storage, name))
  const png = at('screenshots/login.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]))
  Object.assign(rig.env, { LAKI_WORKSPACE: w.id, LAKI_TAB: tab.id })
  const r = await rig.cli('phone', 'send', png, '--caption', 'The new <page> sk-ant-api03-' + 'a'.repeat(95))
  assert.equal(r.out.trim(), 'login.png sent to Telegram', r.err)
  const photo = b.of('sendDocument')[0] // M18: a PNG, sharp as it is
  assert.equal(b.of('sendPhoto').length, 0)
  const topic = b.of('createForumTopic')
  assert.equal(topic.length, 1)
  assert.deepEqual([photo.body.document, photo.body.chat_id, photo.body.disable_notification, photo.body.message_thread_id], [{ name: 'login.png', bytes: 8 }, String(ME), 'true', String(Object.values(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).telegram.threads)[0])])
  assert.match(photo.body.caption, /^The new &lt;page&gt; [\s\S]*\n<i>claude · fix-login<\/i>$/)
  assert.ok(!photo.body.caption.includes('sk-ant-api03'), 'a secret in the caption is masked')

  // M18: a JPEG is a photo; --as says which; not a photo to Telegram: the same file as a document; a PDF is one at once
  const from = { ws: w.id, tab: tab.id }
  const docs = () => b.of('sendDocument').map(c => c.body.document.name), photos = () => b.of('sendPhoto').map(c => c.body.photo.name)
  const jpg = at('cat.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))
  await rig.rpc('phoneSend', { path: jpg, from })
  assert.deepEqual([docs(), photos()], [['login.png'], ['cat.jpg']])
  assert.equal((await rig.cli('phone', 'send', jpg, '--as', 'document')).code, 0)
  assert.deepEqual([docs(), photos()], [['login.png', 'cat.jpg'], ['cat.jpg']])
  assert.deepEqual((await rig.rpc('phoneSend', { path: at('tall.png', Buffer.from([0x89, 0x50, 0])), as: 'photo', from })).sent, ['Telegram'])
  await rig.rpc('phoneSend', { path: at('invoice.pdf', '%PDF-1.4 \0'), from })
  assert.deepEqual(docs().slice(2), ['tall.png', 'invoice.pdf'])
  assert.equal(photos().length, 2)
  await assert.rejects(rig.rpc('phoneSend', { path: join(me.storage, 'invoice.pdf'), as: 'photo', from }), /can't go as a photo/)
  await assert.rejects(rig.rpc('phoneSend', { path: png, as: 'sticker', from }), /as: photo or document/)

  // S54: a compressed archive goes, and says it wasn't looked into; a real picture's bytes are never read as words
  const zip = await rig.rpc('phoneSend', { path: at('logs.zip', 'PK\x03\x04\0\0'), caption: 'The logs', from })
  assert.equal(zip.note, 'Archive: contents not checked for secrets')
  assert.match(b.of('sendDocument').at(-1)!.body.caption, /^The logs\s+Archive: contents not checked for secrets\s/)
  assert.match((await rig.cli('phone', 'send', join(me.storage, 'logs.zip'))).out, /logs\.zip sent to Telegram\nArchive: contents not checked/)
  await rig.rpc('phoneSend', { path: at('noise.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), Buffer.from(` ghp_${'a1B2'.repeat(9)} `)])), from })
  assert.equal(docs().at(-1), 'noise.png')

  // a reply to the photo is that agent's
  b.message('Make the button blue', { reply: photo.id })
  await until(async () => (await rig.screen(tab.id)).includes('Make the button blue'), 'the reply at its agent')

  // its topic deleted in Telegram: a new one
  const was = Number(photo.body.message_thread_id)
  b.gone.add(was)
  await rig.rpc('phoneSend', { path: png, from })
  assert.notEqual(Number(b.of('sendDocument').at(-1)!.body.message_thread_id), was)

  // what never goes
  const n = b.calls.filter(c => /^send(Photo|Document)$/.test(c.method)).length
  writeFileSync(join(me.path, '.env'), 'KEY=fake-secret')
  writeFileSync(join(rig.home, 'mine.txt'), 'private')
  const key = `token: ghp_${'a1B2'.repeat(9)}`
  const late = at('build.log', `${'a line of a build\n'.repeat(300_000)}${key}`), wide = at('wide.txt', Buffer.from(`\ufeff${key}`, 'utf16le')) // past 5 MB; UTF-16
  for (const [path, why] of [[late, /has what looks like/], [wide, /has what looks like/], [join(me.path, '.env'), /not a file you can show/], [join(rig.home, 'mine.txt'), /not a file you can show|no temp files/], [me.storage, /a folder/], [at('empty.txt', ''), /is empty/], [at('keys.txt', key), /has what looks like/],
    // S54: a zero byte doesn't hide one: at its start, UTF-16 with no mark (either order), a database, a late one, a picture by name only
    [at('nul.txt', `a\0${key}`), /has what looks like/], [at('le.txt', Buffer.from(`Привіт ${key}`, 'utf16le')), /has what looks like/], [at('be.txt', Buffer.from(key, 'utf16le').swap16()), /has what looks like/],
    [at('app.sqlite', `SQLite format 3\0\x10\0${'\0'.repeat(9000)}${key}\0`), /has what looks like/], [at('late.bin', `${'x\n'.repeat(5000)}\0${key}`), /has what looks like/], [at('fake.png', `not a picture\0${key}`), /has what looks like/]] as const) await assert.rejects(rig.rpc('phoneSend', { path, from }), why, path)
  await assert.rejects(rig.rpc('phoneSend', { path: png }), /in a workspace only/)
  const refused = async (o: object, back: object, why: RegExp) => (await rig.rpc('telegramSet', o), await assert.rejects(rig.rpc('phoneSend', { path: png, from }), why), await rig.rpc('telegramSet', back))
  await refused({ detail: 'titles' }, { detail: '' }, /no more than titles/)
  await refused({ pushOff: true }, { pushOff: false }, /only when you ask there/)
  await rig.rpc('dndSet', { minutes: 30 })
  await assert.rejects(rig.rpc('phoneSend', { path: png, from }), /Do not disturb is on/)
  // U61: you send one from the window while quiet; an agent can't say it's you, and the rest of the rules hold
  await assert.rejects(rig.rpc('phoneSend', { ws: w.id, path: png, byUser: true, from }), /an agent can't send a file as the user/)
  await assert.rejects(rig.rpc('phoneSend', { ws: w.id, path: join(me.path, '.env'), byUser: true }), /not a file you can show/)
  assert.deepEqual((await rig.rpc('phoneSend', { ws: w.id, path: png, byUser: true })).sent, ['Telegram'])
  assert.match(b.of('sendDocument').at(-1)!.body.caption, /from you · fix-login/)
  await rig.rpc('dndSet', { off: true })
  await rig.rpc('wsSet', { id: w.id, muted: true })
  await assert.rejects(rig.rpc('phoneSend', { path: png, from }), /is muted/)
  assert.equal(b.calls.filter(c => /^send(Photo|Document)$/.test(c.method)).length, n + 1, 'nothing went but yours')
  assert.ok(!daemonLog(rig).includes(TOKEN))
})

test("M16: at Notify no file goes, and words there are told that nothing comes back, once, and go nowhere", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const path = join(me.storage, 'cat.jpg')
  writeFileSync(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))
  const from = { ws: w.id, tab: tab.id }
  await rig.rpc('phoneSend', { path, from })
  const sent = b.of('sendPhoto')[0]
  await rig.rpc('telegramSet', { level: 'notify' })
  await assert.rejects(rig.rpc('phoneSend', { path, from }), /not sent: Telegram is set to pushes only \(Settings › Telegram\): switch to Answer for files/)
  assert.equal(b.of('sendPhoto').length, 1)
  b.message('Make it blue', { reply: sent.id })
  b.message('Hello?')
  const told = () => b.of('sendMessage').filter(c => /set to pushes only: answer on your Mac, or switch to Answer/.test(c.body.text))
  await until(() => told().length, 'told')
  await sleep(500)
  assert.equal(told().length, 1, 'once')
  assert.ok(!(await rig.screen(tab.id)).includes('Make it blue'))
})

test("A52: tries that fail don't use up the 10 files in 10 minutes, and say why; ten at once don't get past them", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const path = join(me.storage, 'cat.jpg')
  writeFileSync(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))
  const from = { ws: w.id }
  b.broken.on = true
  for (let i = 0; i < 12; i++) await assert.rejects(rig.rpc('phoneSend', { path, from }), /not sent: .*Bad Gateway/)
  assert.ok(!(await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).phone, 'nothing for the phone')
  b.broken.on = false
  const got = await Promise.allSettled(Array.from({ length: 12 }, () => rig.rpc('phoneSend', { path, from })))
  assert.equal(got.filter(x => x.status === 'fulfilled').length, 10)
  await assert.rejects(rig.rpc('phoneSend', { path, from }), /10 files in 10 minutes at most/)
})

test("M35: an Office file's text is looked into before it goes: one with a key stays, a clean one carries no warning, an encrypted one does", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage)), 'its folder')
  const send = (name: string, data: Buffer) => (writeFileSync(join(me.storage, name), data), rig.rpc('phoneSend', { path: join(me.storage, name), caption: 'Here', from: { ws: w.id } }))
  const [key, note] = [`token: ghp_${'a1B2'.repeat(9)}`, 'Archive: contents not checked for secrets']
  for (const [name, data] of [['plan.docx', docx('# Plan', key)], ['costs.xlsx', xlsx({ Costs: [['a', 'b'], ['1', key]] })], ['deck.pptx', pptx(['Hello'], [key])]] as const) await assert.rejects(send(name, data), /has what looks like/, name)
  // where the readers don't look: a comment (in two runs), a link's address, a header, the 21st sheet, a cell's note
  const body = { 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Ship it</w:t></w:r></w:p></w:body></w:document>' }
  const ghp = key.slice(7)
  const hidden: [string, Buffer][] = [
    ['comment.docx', zip({ ...body, 'word/comments.xml': `<w:comments><w:comment w:id="0"><w:p><w:r><w:t>${ghp.slice(0, 9)}</w:t></w:r><w:r><w:t>${ghp.slice(9)}</w:t></w:r></w:p></w:comment></w:comments>` })],
    ['link.docx', zip({ ...body, 'word/_rels/document.xml.rels': `<Relationships><Relationship Id="r1" Target="https://example.com/?k=${ghp}" TargetMode="External"/></Relationships>` })],
    ['header.docx', zip({ ...body, 'word/header1.xml': `<w:hdr><w:p><w:r><w:t>Key:</w:t><w:br/><w:t>${ghp}</w:t></w:r></w:p></w:hdr>` })],
    ['many.xlsx', xlsx(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`S${i}`, [[i === 20 ? key : 'a']]])))],
    ['note.xlsm', zip({ 'xl/workbook.xml': '<workbook/>', 'xl/comments1.xml': `<comments><comment ref="A1"><text><t>${ghp}</t></text></comment></comments>` })],
  ]
  for (const [name, data] of hidden) await assert.rejects(send(name, data), /has what looks like/, name)
  assert.equal(b.of('sendDocument').length, 0, 'none of them went')
  for (const [name, data] of [['plan.docx', docx('# Plan', 'Ship it')], ['costs.xlsx', xlsx({ Costs: [['a', '1']] })], ['deck.pptx', pptx(['Hello'])]] as const) assert.equal((await send(name, data)).note, undefined, name)
  assert.doesNotMatch(b.of('sendDocument').map(c => c.body.caption).join(), /not checked/)
  assert.equal((await send('object.docx', zip({ ...body, 'word/embeddings/oleObject1.bin': 'x', 'word/media/image1.png': 'y' }))).note, note, 'an object in it: not looked into')
  for (const name of ['locked.docx', 'locked.xlsm']) assert.equal((await send(name, locked)).note, note, name)
  assert.match(b.of('sendDocument').at(-1)!.body.caption, /^Here\s+Archive: contents not checked/)
})

test("M17: what went to the phone is kept for its page (phone/, the newest 10) and told by Web Push, its name and place, never its bytes; a remote page can't send one", async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const wsOf = () => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage))
  const me = await until(wsOf, 'its folder')
  const path = join(me.storage, 'cat.jpg')
  writeFileSync(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))
  for (let i = 0; i < 9; i++) await rig.rpc('phoneSend', { path, caption: `n${i}`, from: { ws: w.id } })
  for (let i = 9; i < 12; i++) await rig.rpc('phoneSend', { path, caption: `n${i}`, ws: w.id, byUser: true }) // yours: a count of their own
  const { phone } = await wsOf()
  assert.deepEqual(phone.map((x: any) => x.caption), Array.from({ length: 10 }, (_, i) => `n${11 - i}`))
  assert.deepEqual([phone[0].name, phone[1].path, phone[0].path], ['cat.jpg', 'phone/cat-11.jpg', 'phone/cat.jpg'], 'a name of its own; the first one gone, its name free again')
  assert.deepEqual(readFileSync(join(me.storage, phone[0].path)), readFileSync(path))
  assert.deepEqual(readdirSync(join(me.storage, 'phone')).sort(), phone.map((x: any) => x.path.slice(6)).sort(), 'the oldest went')
  await assert.rejects(rig.rpc('phoneSend', { path: join(me.path, '.env'), from: { ws: w.id } }))
  assert.equal(b.of('sendPhoto').length, 12)
  const o = webPushPayload({ format: 'webpush' }, { event: 'file', workspace: w.id, tab: 't1', agent: 'claude', title: 'claude · fix-login: cat.jpg', question: 'The cat', art: phone[0].path })
  assert.deepEqual([o.title, o.body, o.ws, (o as any).art], ['claude · fix-login: cat.jpg', 'The cat', w.id, phone[0].path])
  assert.equal((webPushPayload({ format: 'webpush', detail: 'none' }, { event: 'file', workspace: w.id, tab: 't1', agent: 'claude', title: 'claude · fix-login: cat.jpg', art: phone[0].path }) as any).art, undefined, 'no name at all: no place either')
  assert.deepEqual(spotOf(`#ws=${w.id}&tab=t1&art=phone%2Fcat.jpg`), { ws: w.id, tab: 't1', art: 'phone/cat.jpg' })
  assert.ok(REMOTE_NO.has('phoneSend'))
})

test('M42: a bot’s batch that is held is pushed with what is safe from a phone; a tap acts once; decided on the Mac, its buttons go', async t => {
  const { b, rig } = await paired(t, { LAKI_BATCH_SWEEP_MS: '200' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bt = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.stop()
  const dir = join(rig.data, 'bots', bt.id)
  const step = (batch: string, id: string, o: object = {}) => ({ id, phase: id === 'r' ? 'reduce' : 'map', title: `${batch} ${id}`, prompt: `hush: ${id}`, outputPath: join(dir, 'batches', batch, `${id}.md`), status: 'waiting', ...o })
  const batch = (id: string) => ({ id, bot: bt.id, project: p.id, title: `Audit ${id}`, status: 'running', at: Date.now(), steps: [step(id, 'm1', { status: 'done' }), step(id, 'm2', { writeScope: 'docs' }), step(id, 'r')] })
  for (const id of ['one', 'two', 'three']) mkdirSync(join(dir, 'batches', id), { recursive: true }), writeFileSync(join(dir, 'batches', id, 'm1.md'), 'fine\n')
  const file = join(dir, 'batches.json')
  const saved = (id: string) => JSON.parse(readFileSync(file, 'utf8')).find((x: any) => x.id === id)
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat().filter((k: any) => k.callback_data)
  const pushes = (id: string) => b.of('sendMessage').filter(c => new RegExp(`Audit ${id}`).test(String(c.body.text)) && /batch is held/.test(String(c.body.text)))
  // a tap of before its start counts as too old: past its first poll
  const up = async () => (n => rig.start().then(() => until(() => b.of('getUpdates').length >= n + 3, 'polling again')))(b.of('getUpdates').length)
  // its second step changes a file outside its folder: held
  const hold = async (id: string) => {
    const m = await until(() => (x => x.tabId && x.status === 'running' && x)(saved(id).steps[1]), `${id}'s step at work`)
    const w = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === m.workspaceId), 'its workspace')
    writeFileSync(join(w.path, 'stray.md'), 'x\n')
    await rig.rpc('hook', { tab: m.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: m.tabId, state: 'done', payload: { last_assistant_message: 'did it' } })
    await until(() => saved(id).status === 'held', `${id} held`)
  }
  writeFileSync(file, JSON.stringify([batch('one')]), { mode: 0o600 })
  await up()
  await hold('one')
  const push = (await until(() => pushes('one')[0], 'its push'))!
  assert.match(push.body.text, /1 of 2 steps failed: one m2 \(.*stray\.md\)\. 1 result ready\. Review and allow the changes on the Mac\./)
  assert.deepEqual(keys(push).map((k: any) => k.text), ['1. Retry failed', '2. Reduce with 1', '3. Cancel'], 'never Allow the changes')
  b.tap(keys(push)[0].callback_data)
  await until(() => saved('one').steps[1].tried?.n === 1, 'tried again')
  await until(() => b.of('editMessageText').some(c => /Picked: Retry failed/.test(c.body.text)), 'its message says so')
  b.tap(keys(push)[2].callback_data) // a second tap of the old one: nothing
  // held again: a new push; decided on the Mac meanwhile: its buttons gone, a tap does nothing
  await hold('one')
  const second = (await until(() => pushes('one')[1], 'a second push'))!
  await rig.rpc('botBatchCancel', { id: bt.id, batch: 'one' })
  await until(() => b.of('editMessageText').some(c => c.body.message_id === second.id && /moved on/.test(c.body.text)), 'its buttons gone')
  assert.equal(saved('one').status, 'cancelled')
  // Cancel from the phone
  await rig.stop()
  writeFileSync(file, JSON.stringify([batch('two')]), { mode: 0o600 })
  await up()
  await hold('two')
  const third = (await until(() => pushes('two')[0], 'its push'))!
  b.tap(keys(third)[2].callback_data)
  await until(() => saved('two').status === 'cancelled', 'cancelled')
  // a private project in Recording mode, its step failed before it had a workspace: not pushed
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await rig.stop()
  const three = batch('three')
  Object.assign(three.steps[1], { preset: 'gone' })
  writeFileSync(file, JSON.stringify([three]), { mode: 0o600 })
  await up()
  await until(() => saved('three').status === 'held', 'three held')
  assert.equal(saved('three').steps[1].workspaceId, undefined)
  await sleep(500)
  assert.equal(pushes('three').length, 0)
})

test('F36, F37: a window that waits is pushed when you are away: its choices as buttons, a tap answers it; a longer form on the Mac; muted, quiet, Recording or titles only: none or no words', async t => {
  const { b, rig } = await paired(t, { LAKI_PUSH_HOLD_MS: '300', LAKI_ALERTS_A_TAB: '50', LAKI_ALERTS_A_MINUTE: '50' })
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'shop' })
  const tab = (await rig.rpc('tabNew', { ws: w.id })).id
  const ask = (o: object) => rig.rpc('popupShow', { from: { tab, ws: w.id }, ...o })
  const pushOf = (words: string) => until(() => b.of('sendMessage').find(c => String(c.body.text).includes(words)), `the push: ${words}`)
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat().filter((k: any) => k.callback_data)

  // choices: a button each, answered once; its message says what was picked
  const color = ask({ title: 'Which blue?', body: 'Two of them, token sk-ant-api03-fakefakefakefakefakefake', choices: ['Navy', 'Sky'] })
  const push = (await pushOf('Which blue?'))!
  assert.match(push.body.text, /in shop asks you/)
  assert.doesNotMatch(push.body.text, /fakefakefake/, 'a secret masked')
  assert.deepEqual(keys(push).map((k: any) => k.text), ['1. Navy', '2. Sky'])
  b.tap(keys(push)[1].callback_data)
  assert.equal((await color).choice, 'Sky')
  await until(() => b.of('editMessageText').some(c => /Picked: Sky/.test(c.body.text)), 'its message says so')

  // a form of one choice: its options; answered in Laki: its buttons go
  const form = ask({ title: 'Size?', form: { type: 'object', properties: { size: { type: 'string', enum: ['s', 'l', 'xl'], enumNames: ['Small', 'Large', 'Large'] } }, required: ['size'] } })
  const sized = (await pushOf('Size?'))!
  assert.deepEqual(keys(sized).map((k: any) => k.text), ['1. Small', '2. Large', '3. Large'])
  const id = (await rig.rpc('state')).popups[0].id
  b.tap(keys(sized)[2].callback_data) // two of one name: the one tapped
  assert.deepEqual((await form).values, { size: 'xl' })
  b.tap(keys(sized)[0].callback_data) // a second tap: nothing
  assert.deepEqual(await rig.rpc('popupAnswer', { id, values: { size: 's' } }), { gone: true })

  // two fields: on the Mac, and its message changes as you answer there
  const long = ask({ title: 'Details?', form: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string', enum: ['x', 'y'] } } } })
  const told = (await pushOf('Details?'))!
  assert.deepEqual(keys(told), [])
  assert.match(told.body.text, /Open Laki on your Mac to answer/)
  await rig.rpc('popupAnswer', { id: (await rig.rpc('state')).popups[0].id, values: { a: 'q', b: 'x' } })
  await long
  const left = ask({ title: 'Closed there?', body: 'x', choices: ['Yes'] })
  await pushOf('Closed there?')
  await rig.rpc('popupAnswer', { id: (await rig.rpc('state')).popups[0].id })
  await left
  await until(() => b.of('editMessageText').some(c => /Closed there\?[\s\S]*moved on/.test(c.body.text)), 'answered on the Mac: its buttons gone')

  // none: a muted workspace, Quiet, one Recording mode hides; titles only: who, no words, no buttons
  const none = async (title: string) => {
    const x = ask({ title, body: 'x', choices: ['Yes'] })
    const up = await until(() => rig.rpc('state').then(v => v.popups?.[0]), title)
    await sleep(400)
    assert.ok(!b.of('sendMessage').some(c => String(c.body.text).includes(title)), title)
    await rig.rpc('popupAnswer', { id: up.id })
    await x
  }
  await rig.rpc('wsSet', { id: w.id, muted: true })
  await none('While muted')
  // a workflow's form there too: no tab of its own, its workspace's mute all the same
  await rig.rpc('flowSave', { id: 'form', text: '# Form\nruns in: here\n\n## start\ninput: none\nnext: pick\n\n## pick\npopup: Form muted\nform: {"properties":{"size":{"enum":["s","m"]}}}\nnext: done\n\n## done\nend: success\n' })
  const flow = await rig.rpc('flowStart', { workflow: 'form', project: p.id, ws: w.id })
  await until(() => rig.rpc('state').then(v => v.popups?.[0]), 'its form')
  await sleep(400)
  assert.ok(!b.of('sendMessage').some(c => String(c.body.text).includes('Form muted')), 'a muted form')
  await rig.rpc('flowStop', { id: flow.id })
  await rig.rpc('wsSet', { id: w.id, muted: false })
  await rig.rpc('dndSet', { minutes: 5 })
  await none('While quiet')
  await rig.rpc('dndSet', { off: true })
  // at the Mac: held, then sent if it still waits; hidden meanwhile: not
  await rig.rpc('presence', { idle: 0, locked: false })
  await rig.rpc('wsSet', { id: w.id, private: true })
  const held = ask({ title: 'While held', body: 'x', choices: ['Yes'] })
  const up = await until(() => rig.rpc('state').then(v => v.popups?.[0]), 'held')
  await rig.rpc('settingsSet', { recording: true })
  await sleep(700)
  assert.ok(!b.of('sendMessage').some(c => String(c.body.text).includes('While held')), 'Recording mode on since')
  await rig.rpc('settingsSet', { recording: false })
  await rig.rpc('popupAnswer', { id: up.id })
  await held
  const n = b.of('sendMessage').length
  const later = ask({ title: 'Still there', body: 'x', choices: ['Yes'] })
  await pushOf('Still there')
  assert.equal(b.of('sendMessage').length, n + 1, 'once')
  await rig.rpc('popupAnswer', { id: (await rig.rpc('state')).popups[0].id })
  await later
  await rig.rpc('presence', { idle: 9999, locked: true })
  await rig.rpc('telegramSet', { detail: 'titles' })
  const plain = ask({ title: 'No words', body: 'x', choices: ['Yes'] })
  const bare = (await until(() => b.of('sendMessage').slice(n + 1)[0], 'titles only'))!
  assert.ok(!/No words/.test(bare.body.text) && !keys(bare).length, bare.body.text)
  await rig.rpc('popupAnswer', { id: (await rig.rpc('state')).popups[0].id })
  await plain
})

test("A49: a bot's file: into a topic of its own, its name on it; a reply, or words there, go to that bot; Off, Recording, quiet, a secret, another's file, 10 in 10 minutes: none", async t => {
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url }, { topics: true })
  await rig.rpc('telegramSet', { topics: true })
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Reporter' })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const mine = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'report', ...as })
  const yours = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'yours' })
  const folders = async (id: string) => (await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === id && x.path && x.storage)), 'its folders')) as { id: string; storage: string; path: string }
  const [me, other] = [await folders(mine.id), await folders(yours.id)]
  const at = (dir: string, name: string, data: string | Buffer) => (mkdirSync(dir, { recursive: true }), writeFileSync(join(dir, name), data), join(dir, name))
  const png = at(me.storage, 'chart.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3])) // M18: a JPEG goes as a photo
  const send = (o: object = {}) => rig.rpc('phoneSend', { path: png, caption: 'This week', ...as, ...o })
  assert.deepEqual((await send()).sent, ['Telegram'])
  const photo = b.of('sendPhoto')[0]
  assert.deepEqual(b.of('createForumTopic').map(c => c.body.name), ['Reporter'])
  assert.match(photo.body.caption, /^This week\s+<i>Reporter · report<\/i>$/)
  const topic = Number(photo.body.message_thread_id)
  // C62: it's in the bot's chat too, on the line of the call that sent it, and the model reads nothing of it
  const lines = async () => ((await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat as any[]).filter(m => m.sent)
  const [first] = await lines()
  assert.deepEqual([first.role, first.sent.map((s: any) => [s.path, s.name, s.size, s.caption, s.to])], ['tool', [[realpathSync(png), 'chart.jpg', 8, 'This week', ['Telegram']]]])
  assert.ok(first.sent[0].at > 0)
  or.answers.push(reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_show', arguments: JSON.stringify({ to: 'phone', files: [png], title: 'Again' }) } }] }), reply({ content: 'There.' }), reply({ content: 'Fine.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'to my phone' })
  const shown = (await lines()).at(-1)
  assert.match(shown.text, /laki_show/)
  assert.deepEqual(shown.sent.map((s: any) => [s.name, s.caption]), [['chart.jpg', 'Again']])
  await assert.rejects(send({ path: join(me.storage, 'none.png') }))
  assert.equal((await lines()).length, 2, 'not sent: nothing there')
  await rig.rpc('botAsk', { id: bot.id, text: 'thanks' })
  assert.deepEqual(or.hits.at(-1)!.body.messages.filter((m: any) => m.role === 'user').slice(-2).map((m: any) => /to my phone|thanks/.exec(JSON.stringify(m.content))?.[0]), ['to my phone', 'thanks'], 'no message of it')
  // a chat the caller names counts for nothing: whose bot it is, is main's word
  await assert.rejects(rig.rpc('phoneSend', { path: png, chat: `bot:${bot.id}` }), /in a workspace only/)
  // a reply to the file, and plain words in its topic
  or.answers.push(reply({ content: 'Blue it is.' }), reply({ content: 'Sent again.' }))
  b.message('Make it blue', { reply: photo.id })
  await until(() => b.of('sendMessage').some(c => c.body.text === '🤖 <b>Reporter</b>: Blue it is.'), 'its answer')
  b.message('and once more', { thread: topic })
  const last = await until(() => b.of('sendMessage').find(c => c.body.text === '🤖 <b>Reporter</b>: Sent again.'), 'its answer in the topic')
  assert.equal(last!.body.message_thread_id, topic)
  // a photo with its words, in a reply: the picture and the words to the bot
  or.answers.push(reply({ content: 'I see it.' }))
  b.message('this bar red', { reply: photo.id, photo: [{ file_id: 'p1', file_size: 7 }] })
  await until(() => b.of('sendMessage').some(c => c.body.text === '🤖 <b>Reporter</b>: I see it.'), 'its answer to the picture')
  const heard = JSON.stringify(or.hits.at(-1)!.body.messages.at(-1))
  assert.ok(/this bar red/.test(heard) && /image/.test(heard), heard.slice(0, 500))
  // one it keeps itself (no workspace's)
  const own = at(join(rig.data, 'bots', bot.id, 'artifacts'), 'report.md', '# Week')
  assert.deepEqual((await send({ path: own })).sent, ['Telegram'])
  assert.match(b.of('sendDocument').at(-1)!.body.caption, /<i>Reporter<\/i>$/)
  // what never goes
  await assert.rejects(send({ byUser: true, ws: other.id }), /can't send a file as the user/)
  const n = b.calls.filter(c => /^send(Photo|Document)$/.test(c.method)).length
  await assert.rejects(send({ path: at(other.storage, 'theirs.png', 'x') }), /not a file you can show|no temp files/)
  await assert.rejects(send({ path: at(me.storage, 'key.txt', `token: ghp_${'a1B2'.repeat(9)}`) }), /has what looks like/)
  await rig.rpc('botSet', { id: bot.id, alerts: 'off' })
  await assert.rejects(send(), /Alerts & popups is Off on its own/)
  await rig.rpc('botSet', { id: bot.id, alerts: 'notice' })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(send(), /Recording mode is on/)
  await rig.rpc('settingsSet', { recording: false })
  await rig.rpc('dndSet', { minutes: 5 })
  await assert.rejects(send(), /Do not disturb is on/)
  await rig.rpc('dndSet', { off: true })
  await rig.rpc('wsSet', { id: mine.id, muted: true })
  await assert.rejects(send(), /is muted/)
  await rig.rpc('wsSet', { id: mine.id, muted: false })
  assert.equal(b.calls.filter(c => /^send(Photo|Document)$/.test(c.method)).length, n)
  for (let i = 0; i < 7; i++) await send()
  await assert.rejects(send(), /10 files in 10 minutes at most from a bot/)
  // the bot gone: its topic too
  await rig.rpc('botRm', { id: bot.id })
  await until(() => b.of('deleteForumTopic').some(c => c.body.message_thread_id === topic), 'its topic gone')
})

// U66: a leading !model (or !effort) for that message only: taken off it, the agent's /model typed first; an unknown one
// said back, nothing sent
test('U66: !model haiku before a message to the agent talked to: its /model first, then the words; an unknown model said back, not sent', async t => {
  const { b, rig } = await paired(t)
  const { ws, tab } = await claude(rig)
  const sent = () => b.of('sendMessage').length
  const ask = async (text: string) => {
    const n = sent()
    b.message(text)
    await until(() => sent() > n, `an answer to ${text}`)
    return b.of('sendMessage').at(-1)!
  }
  await ask(`/talk ${ws.id}`)
  b.message('!model haiku tidy the readme')
  await until(async () => /answer: tidy the readme/.test(await rig.screen(tab.id)), 'the words, after its /model')
  const screen = await rig.screen(tab.id)
  assert.ok(screen.indexOf('Set model to haiku') >= 0 && screen.indexOf('Set model to haiku') < screen.indexOf('answer: tidy the readme'), screen)
  assert.doesNotMatch(screen, /answer: !model/)
  await until(async () => (await rig.tab(ws.id))?.status === 'idle', 'idle')
  // the reply itself: the turn before's done push can still land meanwhile (it waits up to RISK_MS for its riskiest line)
  const n = sent()
  b.message('!model gpt-9 do it')
  await until(() => b.of('sendMessage').slice(n).some(m => /^Not sent: .*no model gpt-9 for claude/.test(m.body.text)), 'not sent, and why')
  assert.doesNotMatch(await rig.screen(tab.id), /do it/)
})

// X49: a plan limit in your own workspace goes to the phone with Continue on codex; its tap (the tab idle at its limit,
// not waiting) opens a codex tab in the same workspace
test('X49: a plan limit pushed with Continue on codex; the tap opens a codex tab there, no new workspace', async t => {
  const { b, rig } = await paired(t)
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await rig.rpc('hook', { tab: tab.id, state: 'failed', payload: { error: 'rate_limit', last_assistant_message: "You've hit your limit · resets in 2 hours" } })
  const push = (await until(() => b.of('sendMessage').find(c => /plan limit/.test(c.body.text) && c.body.reply_markup?.inline_keyboard?.length), 'the limit push'))!
  assert.match(JSON.stringify(push.body.reply_markup), /Continue on codex/)
  const count = (await rig.rpc('state')).workspaces.length
  await sleep(300) // a view change or two meanwhile: the button stays
  b.tap(`${push.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0]}:1`)
  const nt = await until(async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; preset?: string }) => x.workspace === ws.id && x.preset === 'codex'), 'a codex tab there')
  assert.equal(nt.perm, '')
  assert.equal((await rig.rpc('state')).workspaces.length, count, 'no workspace made')
})

// M28: a bot asked from Telegram: its later lines (a routine's answer, its Done) go back to that chat, after a restart too
test('M28: a bot asked from Telegram sends its later routine and Done lines there, after a restart', async t => {
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const helper = await rig.rpc('botAdd', { name: 'Helper Bot' })
  or.answers.push(reply({ content: 'On it.' }))
  b.message('Helper Bot: watch the nightly')
  await until(() => b.of('sendMessage').some(c => c.body.text === '🤖 <b>Helper Bot</b>: On it.'), 'its answer')
  assert.equal((await rig.rpc('state')).bots.find((x: any) => x.id === helper.id).via.to, 'telegram')
  await rig.stop()
  await rig.start()
  const s = await rig.rpc('scheduleSet', { project: p.id, when: 'every day at 9am', prompt: 'check the nightly', askBot: helper.id })
  or.answers.push(reply({ content: 'Done: the nightly passed, ghp_fakeTelegramToken1234567890abcdefABCD' }))
  await rig.rpc('scheduleRun', { id: s.id })
  const line = await until(() => b.of('sendMessage').find(c => /^🤖 <b>Helper Bot<\/b>: Done: the nightly passed/.test(c.body.text)), 'its routine line in the chat')
  assert.ok(!line!.body.text.includes('ghp_fakeTelegramToken'), 'a secret masked')
  // a Done: held (an item not checked), then said again: to Telegram when it was asked there, never when asked in the window
  await rig.rpc('telegramSet', { level: 'control' })
  const chat = `bot:${helper.id}`
  const free = () => until(async () => !(await rig.rpc('aiState', { chat })).busy, 'free')
  const held = async (ask: () => unknown, day: string) => {
    await free()
    or.answers.push(reply({ content: `Done: the ${day} row is on the board, as you asked today.` }), reply({ content: `Done: the ${day} row is there, seen on the board now.` }))
    await ask()
    await until(async () => (await rig.rpc('aiState', { chat })).chat.some((m: any) => m.text?.startsWith(`Done: the ${day} row is there`)), 'said again')
    await free()
  }
  const out = (words: string) => b.of('sendMessage').filter(c => c.body.text.includes(words)).length
  or.answers.push(reply({ content: '', tool_calls: [{ id: 'f1', type: 'function', function: { name: 'laki_bot_focus', arguments: JSON.stringify({ op: 'set', kind: 'link', ref: 'https://127.0.0.1:1/board', title: 'Board', items: ['a new row'] }) } }] }), reply({ content: 'The board it is.' }))
  await rig.rpc('botAsk', { id: helper.id, text: 'We work on the board' })
  await held(() => rig.rpc('botAsk', { id: helper.id, text: 'is it in?' }), 'Tuesday')
  await held(() => b.message('Helper Bot: is it in now?'), 'Friday')
  await until(() => out('the Friday row is there') === 1, 'the one asked there')
  assert.equal(out('the Tuesday row'), 0, 'nothing of the one asked in the window')
})

test("M38: Telegram's pushes that fail are in the view; off and on again, or another person paired, starts from none", async t => {
  const { b, rig } = await paired(t, { LAKI_PUSH_WAIT_MS: '50' })
  await rig.rpc('settingsSet', { pushAtMac: 'push' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tab = await rig.tab((await rig.rpc('wsNew', { project: p.id, preset: 'claude' })).id)
  await until(async () => (await rig.screen(tab.id)).includes('>'), 'claude up')
  const fails = async () => (await rig.rpc('state')).pushFails
  const three = async () => {
    b.broken.words = true
    for (let i = 0; i < 3; i++) {
      const was = b.of('sendMessage').length
      await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
      await sleep(150) // the view goes out with it running: that turn's end is a new push
      await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'done' } })
      await until(() => b.of('sendMessage').length > was, 'its push')
    }
    const [f] = await until(fails, 'said')
    assert.deepEqual([f.to, f.n, /blocked by the user/.test(f.why)], ['telegram', 3, true])
  }
  await rig.rpc('telegramSet', { done: true })
  await three()
  await assert.rejects(rig.rpc('telegramTest'), /blocked by the user/)
  b.broken.words = false
  assert.equal(await rig.rpc('telegramTest'), true)
  assert.equal(await fails(), undefined, 'M40: its Send test got there')
  await three()
  await rig.rpc('telegramSet', { off: true })
  assert.equal(await fails(), undefined, 'off: nothing to say')
  await rig.rpc('telegramSet', { off: false })
  assert.equal(await fails(), undefined, 'on again: from none')
  await three()
  await rig.rpc('telegramSet', { unpair: true })
  b.message(`/start ${new URL((await rig.rpc('telegramPair')).link).searchParams.get('start')}`, { from: 70 })
  await until(async () => (await rig.rpc('state')).telegram?.user, 'another one paired')
  assert.equal(await fails(), undefined, "not the last one's")
})

test("S88: an extension's risky tool ask on Telegram offers Deny alone; a forged yes does nothing and it still waits; the no refuses it", async t => {
  const { b, rig } = await paired(t, { LAKI_TOOL_WAIT: '8000' })
  mkdirSync(join(rig.data, 'widgets', 'dep'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'dep', 'widget.json'), JSON.stringify({ name: 'Deploys', actions: { go: { run: 'echo ran >> "$HOME/ran"', tool: { description: 'Deploy it', input: { to: 'string' } } } } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'dep', on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'shop' })
  let over = ''
  const c = rig.rpc('widgetToolCall', { id: 'dep', action: 'go', input: { to: 'x; sudo rm -rf /tmp/y' }, from: { ws: ws.id } }).then(() => (over = 'ran'), (e: Error) => (over = e.message))
  const card = (await until(() => b.of('sendMessage').find(m => /asks to run go/.test(m.body.text)), 'its message'))!
  const btns = card.body.reply_markup.inline_keyboard.flat()
  assert.deepEqual(btns.map((x: { text: string }) => x.text), ['2. Deny'])
  assert.match(card.body.text, /risky: allow it in Laki/)
  b.tap(btns[0].callback_data.replace(/:2$/, ':1'))
  await sleep(700)
  assert.deepEqual([over, existsSync(join(rig.home, 'ran'))], ['', false], 'it still waits')
  b.tap(btns[0].callback_data)
  await c
  assert.match(over, /Deploys go: denied/)
})

// M45: a bot's question and its Done reach the phone, as an agent's do (botPhone.ts)
test('M53: an update is taken once, over a restart before Telegram heard so too; what came meanwhile arrives; another bot, or a day on: from the start', async t => {
  assert.equal(pollFrom(undefined), 0)
  assert.equal(pollFrom({ id: 41, at: Date.now() - 3600e3 }), 42)
  assert.equal(pollFrom({ id: 41, at: Date.now() - 25 * 3600e3 }), 0, 'after a week’s silence the next number may be lower')
  const { b, rig } = await paired(t)
  const { ws, tab } = await claude(rig)
  await rig.rpc('telegramSet', { level: 'answer' })
  b.message(`/talk ${ws.id}`)
  const heard = async (rx: RegExp) => String(await rig.rpc('screen', { target: tab.id, lines: 200 })).split('\n').filter(l => rx.test(l) && /^\s*[>❯]/.test(l)).length
  b.broken.next = true
  b.message('merge it once')
  await until(async () => (await heard(/merge it once/)) === 1, 'the agent has it')
  assert.ok(b.broken.polls, 'no poll went past it')
  assert.equal((await rig.rpc('state')).telegram.seen, undefined, 'not in the view')
  await rig.stop()
  b.message('and this, sent while Laki was down')
  b.broken.polls = false
  await rig.start()
  await until(async () => (await heard(/while Laki was down/)) === 1, 'the one sent meanwhile')
  assert.equal(await heard(/merge it once/), 1, 'not again')
})

test('M55: a bot’s question that goes with its default says so in its push and where Telegram asked, with Wait for me; tapped, it waits; not, it says what it went with', async t => {
  const or = await openrouter(t, [], (x: any) => {
    const m = x.messages.findLast((y: any) => y.role === 'user')
    const w = typeof m.content === 'string' ? m.content : m.content.map((c: any) => c.text ?? '').join('')
    if (x.messages.at(-1).role === 'tool' || /did not answer/.test(w)) return reply({ content: 'On it.' })
    if (/which/.test(w)) return reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Which project?', options: ['web', 'api'], default: 'web', by: '2h' }) } }] })
    return reply({ content: 'Noted.' })
  })
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url, LAKI_PUSH_HOLD_MS: '400', LAKI_ALERTS_A_TAB: '50', LAKI_ALERTS_A_MINUTE: '50' })
  await rig.rpc('telegramSet', { level: 'answer' })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const chat = `bot:${(await rig.rpc('botAdd', { name: 'Helper' })).id}`
  const at = () => rig.rpc('aiState', { chat })
  const open = async () => (await at()).chat.findLast((m: any) => m.ask).ask
  const idle = () => until(async () => !(await at()).busy, 'its turn over')
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data: string }[]
  const edit = (rx: RegExp) => until(() => b.of('editMessageText').findLast(c => rx.test(c.body.text)), `edited: ${rx}`) as Promise<Call>

  // the push: the line, the button; tapped: no time any more, its choices still there and still answer
  await rig.rpc('aiAsk', { chat, text: 'which one?' })
  await idle()
  const push = await until(() => b.of('sendMessage').find(c => /Helper asks you/.test(c.body.text)), 'pushed') as Call
  assert.match(push.body.text, /Which project\?\nNo answer by \d\d:\d\d: it goes with “web”/)
  assert.deepEqual(keys(push).map(k => k.text), ['1. web', '2. api', '3. Wait for me'])
  b.tap(keys(push)[2].callback_data)
  const waits = await edit(/Which project\?\nWaits for you/)
  assert.deepEqual(keys(waits).map(k => k.text), ['1. web', '2. api'])
  assert.equal((await open()).auto, undefined)
  assert.equal((await open()).picked, undefined)
  b.tap(keys(push)[2].callback_data) // again, before the edit came: it still asks
  await sleep(300)
  assert.doesNotMatch(b.of('editMessageText').at(-1)!.body.text, /moved on/)
  b.tap(keys(waits)[1].callback_data)
  await edit(/Picked: api/)
  assert.doesNotMatch((await edit(/Picked: api/)).body.text, /No answer by|Waits for you/)
  await idle()

  // asked from Telegram: the same under the question; Wait for me
  const here = async (n: number) => (await until(() => b.of('sendMessage').filter(c => keys(c).some(k => /^nav:q:/.test(k.callback_data ?? ''))).length >= n, `asked there ${n}`), b.of('sendMessage').filter(c => keys(c).some(k => /^nav:q:/.test(k.callback_data ?? '')))[n - 1])
  b.message('Helper: which one here?')
  const q = await here(1)
  assert.match(q.body.text, /No answer by \d\d:\d\d: it goes with “web”/)
  assert.deepEqual(keys(q).map(k => k.text), ['web', 'api', 'Wait for me'])
  await idle()
  b.tap(keys(q)[2].callback_data)
  assert.deepEqual(keys(await edit(/Which project\?[\s\S]*<i>Waits for you/)).map(k => k.text), ['web', 'api'])
  assert.equal((await open()).auto, undefined)

  // nobody answers: it went with it, and both say so
  b.message('Helper: which one now?')
  await here(2)
  await idle()
  await rig.rpc('scheduleTick', { now: Date.now() + 2.1 * 3600e3 })
  await until(async () => (await open()).picked === 'web', 'gone with')
  assert.equal(keys(await edit(/Which project\?[\s\S]*Went with “web” \(no answer by \d\d:\d\d\)/)).length, 0)
})

test("M45: a bot's question is pushed once, a tap answers it, over a restart no second one; an act's has no buttons; asked from Telegram: only its own; answered at the Mac first, Quiet, its notifications off: none; its Done once", async t => {
  const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const or = await openrouter(t, [], (x: any) => {
    const m = x.messages.findLast((y: any) => y.role === 'user')
    const w = typeof m.content === 'string' ? m.content : m.content.map((c: any) => c.text ?? '').join('')
    if (x.messages.at(-1).role === 'tool') return reply({ content: '' })
    if (/finish it/.test(w)) return reply({ content: 'Done: wrote the login page and its three tests in src/login.ts.' })
    if (/build in (\S+)/.test(w)) return call('laki_new_workspace', { project: /build in (\S+)/.exec(w)![1], prompt: 'build', preset: 'none', name: 'built' })
    if (/tidy (\S+)/.test(w)) return call('laki_delete', { id: /tidy (\S+)/.exec(w)![1] })
    if (/which/.test(w)) return call('laki_ask', { question: 'Which project?', options: ['web', 'api'] })
    return reply({ content: 'Noted.' })
  })
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url, LAKI_PUSH_HOLD_MS: '400', LAKI_ALERTS_A_TAB: '50', LAKI_ALERTS_A_MINUTE: '50' })
  await rig.rpc('telegramSet', { level: 'answer' })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const chat = `bot:${bot.id}`
  const at = () => rig.rpc('aiState', { chat })
  const says = async (text: string) => (await rig.rpc('aiAsk', { chat, text }), await until(async () => !(await at()).busy, 'its turn over'), (await at()).chat.findLast((m: any) => m.ask))
  const sent = (rx: RegExp) => b.of('sendMessage').filter(c => rx.test(c.body.text))
  const asks = () => sent(/Helper asks you/)
  const keys = (c: Call) => (c.body.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data: string }[]

  const card = await says('which one?')
  await until(() => asks().length === 1, 'pushed')
  assert.match(asks()[0].body.text, /Which project\?/)
  assert.deepEqual(keys(asks()[0]).filter(k => /web|api/.test(k.text)).length, 2)
  await rig.stop()
  await rig.start()
  await rig.rpc('scheduleTick')
  await sleep(500)
  assert.equal(asks().length, 1, 'a restart: not again')
  assert.equal(card.ask.picked, undefined)

  await says('which one now?')
  await until(() => asks().length === 2, 'another question: another push')
  b.tap(keys(asks()[1]).find(k => /api/.test(k.text))!.callback_data)
  await until(async () => (await at()).chat.findLast((m: any) => m.ask).ask.picked === 'api', 'picked by the tap')
  await until(() => b.of('editMessageText').some(c => /Picked: api/.test(c.body.text)), 'its message says so')
  await until(async () => !(await at()).busy, 'its answer')
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages), /a tap on the user's phone/, "not the user's own words")

  // Laki acts on it: its words, no buttons
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'old' })
  await says(`tidy ${ws.id}`)
  await until(() => asks().length === 3, 'pushed too')
  assert.equal(keys(asks()[2]).filter(k => /tap/.test(k.callback_data ?? '')).length, 0)
  assert.match(asks()[2].body.text, /Open Laki on your Mac to answer\./)

  // its Done: once
  await says('finish it')
  await until(() => sent(/Helper: done/).length === 1, 'its Done')
  assert.match(sent(/Helper: done/)[0].body.text, /wrote the login page/)

  // from Telegram: its thread shows it, no push beside it
  b.message('Helper: which one here?')
  await until(() => b.of('sendMessage').some(c => keys(c).some(k => /^nav:q:/.test(k.callback_data ?? ''))), 'asked there')
  await sleep(300)
  assert.equal(asks().length, 3)
  await until(async () => !(await at()).busy, 'over')

  // you at the Mac: answered before pushAfter: none; left open: then
  await rig.rpc('presence', { idle: 0, locked: false })
  const mac = await says('which one at the Mac?')
  await rig.rpc('aiAnswer', { chat, id: mac.ask.id, n: 0 })
  await sleep(700)
  assert.equal(asks().length, 3)
  await until(async () => !(await at()).busy, 'over')
  await rig.rpc('presence', { idle: 0, locked: false })
  await says('which one, left open?')
  await until(() => asks().length === 4, 'once pushAfter is over')
  await rig.rpc('presence', { idle: 0, locked: true })

  // Quiet, its Notifications off: none; asks: no Done
  await rig.rpc('dndSet', { minutes: 30 })
  await says('which one, quiet?')
  await rig.rpc('dndSet', { off: true })
  // its Done about a muted workspace alone: none
  mkdirSync(join(rig.home, 'gh'), { recursive: true })
  writeFileSync(join(rig.home, 'gh', 'pr.json'), JSON.stringify({ number: 5, state: 'OPEN', url: 'https://example.invalid/pr/5', title: 'Built', statusCheckRollup: [] })) // no check under way: nothing holds its Done
  await says(`build in ${p.id}`)
  const its = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.fromBot?.id === bot.id), 'one it started')
  await rig.rpc('wsSet', { id: its.id, muted: true })
  await says('finish it')
  await sleep(300)
  assert.equal(sent(/Helper: done/).length, 1, 'muted')
  await rig.rpc('wsSet', { id: its.id, muted: false })
  await says('finish it')
  await until(() => sent(/Helper: done/).length === 2, 'unmuted: told')
  await rig.rpc('botSet', { id: bot.id, notify: 'asks' })
  await says('finish it')
  await rig.rpc('botSet', { id: bot.id, notify: 'off' })
  await says('which one, off?')
  await sleep(300)
  assert.deepEqual([asks().length, sent(/Helper: done/).length], [4, 2])
})

test('M48: what waited while the Mac slept: one answer for all, nothing sent by itself; Send now once, in order; /new only named; Drop, another person and Off empty it', async t => {
  const { b, rig } = await paired(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'night' })
  const tab = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent')) as any
  b.message('/talk night')
  await until(() => rig.rpc('state').then(v => v.telegram?.focus === ws.id || JSON.stringify(b.calls).includes('night')), 'talking to it')
  const sums = () => b.of('sendMessage').filter(c => /Laki was off when you sent/.test(c.body.text))
  const sent = async () => rig.fakeLog().length && (await rig.screen(tab.id))
  await rig.stop()
  b.message('first <one>', { ago: 7200 })
  b.message(`/new ${'demo'} build it`, { ago: 5000 })
  b.message('second one', { ago: 3600 })
  b.message('third one', { ago: 600 })
  await rig.start()
  await until(() => sums().length === 1, 'one answer')
  await sleep(700)
  const [one] = sums()
  assert.equal(sums().length, 1, 'one for all three')
  assert.match(one.body.text, /^Laki was off when you sent these 3 messages\. Not sent yet:\n• <i>.+<\/i> first &lt;one&gt;\n• .+ second one\n• .+ third one\nNot sent: \/new, type it again$/)
  assert.deepEqual(one.body.reply_markup.inline_keyboard[0].map((x: any) => x.text), ['Send now', 'Drop'])
  assert.doesNotMatch(String(await sent()), /second one/, 'nothing by itself')
  const n = (await rig.rpc('state')).workspaces.length
  const go = one.body.reply_markup.inline_keyboard[0][0].callback_data
  const tapped = () => b.of('answerCallbackQuery').map(c => c.body.text)
  b.tap(go, { from: 99 })
  await sleep(300)
  assert.ok(!tapped().includes('Sending'), "another person's tap: nothing")
  b.tap(go)
  b.tap(go)
  await until(() => tapped().some(x => /Done already/.test(x)), 'the second tap does nothing')
  const got = (await until(async () => (x => /third one/.test(x) && x)(await rig.screen(tab.id)), 'all three at its agent')) as string
  const at = ['first <one>', 'second one', 'third one'].map(x => got.indexOf(x))
  assert.ok(at[0] >= 0 && at[0] < at[1] && at[1] < at[2], got)
  assert.equal((await rig.rpc('state')).workspaces.length, n, '/new never ran')
  // Drop; then Telegram turned off: its list is gone
  b.message('fourth', { ago: 600 })
  await until(() => sums().length === 2, 'another')
  b.tap(sums()[1].body.reply_markup.inline_keyboard[0][1].callback_data)
  await until(() => tapped().includes('Dropped'), 'dropped')
  b.message('fifth', { ago: 600 })
  await until(() => sums().length === 3, 'a third')
  await rig.rpc('telegramSet', { off: true })
  await rig.rpc('telegramSet', { off: false })
  const before = tapped().length
  b.tap(sums()[2].body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => tapped().length > before, 'answered')
  assert.match(tapped().at(-1)!, /Done already, or too old/)
  assert.doesNotMatch(await rig.screen(tab.id), /fourth|fifth/)
})

test('M48: Send now to Laki AI: each asked once the one before is answered, none refused', async t => {
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'tg'].join('-') })
  await rig.rpc('settingsSet', { ai: { on: true } })
  b.message('/ai')
  await until(() => b.of('sendMessage').some(c => /Laki AI/.test(c.body.text)), 'talking to Laki AI')
  or.answers.push(reply({ content: 'One.' }), reply({ content: 'Two.' }))
  b.message('late one', { ago: 600 })
  b.message('late two', { ago: 500 })
  const sum = () => b.of('sendMessage').filter(c => /Laki was off when you sent these 2/.test(c.body.text)).at(-1)
  b.tap((await until(sum, 'one answer for both') as any).body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => b.of('sendMessage').some(c => /Two\./.test(c.body.text)), 'both answered')
  assert.equal(b.of('sendMessage').filter(c => /still answering/.test(c.body.text)).length, 0)
})
test('M48: the late list: twenty at most, a day at most, the newest list only', () => {
  const m = (text: string, date = 1e9) => ({ message_id: 1, chat: { id: 1 }, date, text }) as never
  lateDrop()
  assert.equal(lateSay(x => x), undefined, 'nothing late: nothing said')
  for (let i = 0; i < 23; i++) lateAdd(m(`m${i} ${'x'.repeat(80)}`), 1000)
  const a = lateSay(x => x, 1000)!
  assert.match(a.text, /these 20 messages[\s\S]*m3 x{55,57}…[\s\S]*3 older ones are not kept/)
  assert.equal(lateSay(x => x), undefined, 'said once')
  lateAdd(m('new'), 2000)
  const b = lateSay(x => x, 2000)!
  assert.equal(lateTake(a.id!, 2000), undefined, "an older answer's button")
  assert.equal(lateTake(b.id!, 2000 + 25 * 3600e3), undefined, 'a day over')
  assert.equal(lateTake(b.id!, 2000), undefined, 'and gone')
  lateAdd(m('/stop@laki_bot x'))
  assert.deepEqual(lateSay(x => x), { text: 'Not sent: /stop, type it again' }, 'nothing to send: no buttons')
  lateDrop()
})

test('M49: an album is one message: the words once, its pictures in order, for an agent and a bot; two at once apart; one that fails named; one photo as ever', async t => {
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url, LAKI_TG_ALBUM_MS: '400' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'design' })
  const tab = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent')) as any
  b.message('/talk design')
  await until(async () => (await rig.rpc('state')).telegram?.focus === ws.id || b.of('sendMessage').some(c => /design/.test(c.body.text)), 'talking to it')
  const pic = (id: string) => ({ photo: [{ file_id: id, file_size: 7 }] })
  const lines = async () => (await rig.screen(tab.id)).replace(/\n\s*/g, '')
  const files = (s: string) => s.match(/[\w-]+\.jpg/g) ?? []
  // the words on the second part; another album in the middle of it
  b.message('', { ...pic('p1'), group: 'one' })
  b.message('', { ...pic('p2'), group: 'two' })
  b.message('compare these', { ...pic('p1'), group: 'one' })
  b.message('and these', { ...pic('p2'), group: 'two' })
  b.message('', { ...pic('p1'), group: 'one' })
  const seen = (await until(async () => (s => /compare these[\s\S]*and these|and these[\s\S]*compare these/.test(s) && s)(await lines()), 'both albums')) as string
  const of = (words: string) => files(new RegExp(`${words}((?:[^>]*?\\.jpg)+)`).exec(seen.replace('and these', '\n and these').replace('compare these', '>compare these'))?.[1] ?? '')
  assert.deepEqual([of('compare these').length, of('and these').length], [3, 2], seen)
  assert.deepEqual(of('compare these'), [...of('compare these')].sort(), 'in the order sent')
  assert.equal(seen.match(/compare these/g)!.length, 1, 'its words once')
  // a bot: its pictures in one ask; one that can't be read is named, the rest go on
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'tg'].join('-') })
  await rig.rpc('settingsSet', { bots: true, ai: { on: true } })
  or.answers.push(reply({ content: 'Seen.' }), reply({ content: 'Seen too.' }))
  b.message('/ai')
  await until(() => b.of('sendMessage').some(c => /Laki AI/.test(c.body.text)), 'talking to Laki AI')
  b.message('what are they?', { ...pic('p1'), group: 'ai' })
  b.message('', { ...pic('big'), group: 'ai' })
  b.message('', { ...pic('p2'), group: 'ai' })
  await until(() => or.hits.some(h => /what are they/.test(JSON.stringify(h.body.messages.at(-1)))), 'asked')
  const ask = or.hits.filter(h => /what are they/.test(JSON.stringify(h.body.messages.at(-1))))
  assert.equal(ask.length, 1)
  assert.equal(ask[0].body.messages.at(-1).content.filter((x: any) => x.type === 'image_url').length, 2, 'both in one ask')
  await until(() => b.of('sendMessage').some(c => /^Not taken: 2 of 3 \(.+\)\. The rest went on\.$/.test(c.body.text)), 'the one that failed named')
  await until(() => b.of('sendMessage').some(c => /Seen\./.test(c.body.text)), 'answered')
  const n = or.hits.length
  b.message('and this?', pic('p1'))
  await until(() => or.hits.length > n, 'one photo, at once')
  assert.equal(or.hits.at(-1)!.body.messages.at(-1).content.filter((x: any) => x.type === 'image_url').length, 1)
})

test("M52: the bots' daily summary: one message over two ticks and a restart; Do not disturb holds it, past three hours none; nothing happened: none; Send now; never an agent's", async t => {
  const or = await openrouter(t, [])
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'tg'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Reviewer' })
  const day = () => b.of('sendMessage').filter(c => /Your bots, the last 24 hours/.test(c.body.text))
  const at = (ms: number) => (d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)(new Date(ms))
  const due = Math.floor(Date.now() / 60_000) * 60_000 + 120_000 // its time is still to come as it's set
  await assert.rejects(rig.rpc('settingsSet', { botsDaily: { at: 'noon', to: 'telegram' } }), /HH:MM/)
  await assert.rejects(rig.rpc('botsDailyNow'), /set its time first/)
  await rig.rpc('settingsSet', { botsDaily: { at: at(due - 60_000), to: 'telegram' } })
  assert.deepEqual(await rig.rpc('botsDailyNow'), { sent: false }, 'nothing happened')
  or.answers.push(reply({ content: `Done: merged the fix, key ghp_${'a1B2'.repeat(9)}` }))
  await rig.rpc('botAsk', { id: bot.id, text: 'merge it' })
  const tick = (now = due) => rig.rpc('scheduleTick', { now })
  await rig.rpc('settingsSet', { botsDaily: { at: at(Date.now() - 3600e3), to: 'telegram' } })
  await tick(Date.now())
  await sleep(300)
  assert.equal(day().length, 0, 'set after its time today: from tomorrow')
  await rig.rpc('settingsSet', { botsDaily: { at: at(due - 60_000), to: 'telegram' } })
  await tick(due - 5 * 60_000)
  await tick()
  await until(() => day().length === 1, 'the summary')
  assert.match(day()[0].body.text, /<b>Your bots, the last 24 hours<\/b>\s+(?:<[^>]+>)?• Reviewer: merged the fix, key/)
  assert.doesNotMatch(day()[0].body.text, /a1B2a1B2/, 'masked')
  assert.doesNotMatch(day()[0].body.text, /\$/, 'no costs unless asked for')
  await tick()
  await rig.stop()
  await rig.start()
  await tick(due + 60_000)
  await sleep(500)
  assert.equal(day().length, 1, 'once')
  // the next day: quiet holds it, and past the three hours that day has none
  const next = Math.floor(Date.now() / 60_000) * 60_000 + 24 * 3600e3
  await rig.rpc('settingsSet', { botsDaily: { at: at(next - 60_000), to: 'telegram' } }) // so what's done now is since the last
  or.answers.push(reply({ content: 'Done: tidied up' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'tidy' })
  await rig.rpc('dndSet', { minutes: 30 })
  await tick(next)
  await rig.rpc('dndSet', { off: true })
  await tick(next + 3.2 * 3600e3)
  await sleep(500)
  assert.equal(day().length, 1, 'too late')
  await tick(next + 2 * 3600e3)
  await until(() => day().length === 2, 'quiet over in time')
  assert.deepEqual(await rig.rpc('botsDailyNow'), { sent: true })
  await until(() => day().length === 3, 'Send now')
  // A368: with costs on, its workspaces' agents' are in them
  await rig.stop()
  const today = dayOf(Date.now())
  writeFileSync(join(rig.data, 'usage-days.json'), JSON.stringify({ v: 2, chats: { one: { ws: 'x', bot: bot.id, agent: 'claude', days: { [today]: { 'claude-opus-4-6': { tokens: 1000, cost: 18.5, own: true } } } } } }))
  await rig.start()
  await rig.rpc('settingsSet', { botsDaily: { at: at(next - 60_000), to: 'telegram', spend: true } })
  await rig.rpc('botsDailyNow')
  await until(() => day().length === 4, 'with costs')
  assert.match(day()[3].body.text, /Reviewer: \$18\.50[^]*Spent in all: \$18\.50/)
  await rig.rpc('settingsSet', { botsDaily: null }) // Settings' switch off
  await assert.rejects(rig.rpc('botsDailyNow'), /set its time first/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const from = { ws: ws.id, tab: ((await until(() => rig.tab(ws.id), 'its agent')) as any).id }
  await assert.rejects(rig.rpc('botsDailyNow', { from }), /daily summary/)
  await assert.rejects(rig.rpc('settingsSet', { botsDaily: { at: '09:00', to: 'telegram' }, from }), /botsDaily|user|setting/)
})

test('M46: two bots asked in a row both answer; a second message to a busy one waits in its line, answered once; Take back; each question by its own buttons; Laki AI one at a time', async t => {
  const call = (id: string, name: string, args: object) => reply({ content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const gates = new Map<string, () => void>()
  const held = (who: string, r: ReturnType<typeof reply>) => new Promise<ReturnType<typeof reply>>(ok => gates.set(who, () => ok(r)))
  // each ask by its own words, whenever it comes
  const or = await openrouter(t, [], async (body: any) => {
    const last = String(lastUserOf({ body }))
    if (last.includes('slow one')) return held('slow', reply({ content: 'Slow done.' }))
    if (last.includes('quick two')) return reply({ content: 'Quick done.' })
    if (last.includes('second')) return reply({ content: 'Second done.' })
    if (last.includes('ask me A')) return body.messages.at(-1).role === 'tool' ? reply({ content: 'ok' }) : call('a', 'laki_ask', { question: 'Which A?', options: ['a1', 'a2'] })
    if (last.includes('ask me B')) return body.messages.at(-1).role === 'tool' ? reply({ content: 'ok' }) : call('b', 'laki_ask', { question: 'Which B?', options: ['b1', 'b2'] })
    if (/\na2\b/.test(last)) return reply({ content: 'A took a2.' })
    if (last.includes('laki one')) return held('laki', reply({ content: 'Laki done.' }))
    return reply({ content: 'Hm.' })
  })
  const { b, rig } = await paired(t, { LAKI_AI_API: or.url })
  await rig.rpc('aiKey', { key: 'sk-or-v1-tg' })
  await rig.rpc('settingsSet', { bots: true })
  const alpha = await rig.rpc('botAdd', { name: 'Alpha' })
  await rig.rpc('botAdd', { name: 'Beta' })
  const texts = () => b.of('sendMessage').map(c => String(c.body.text))
  b.message('Alpha: slow one')
  await until(() => gates.has('slow'), 'Alpha at work')
  b.message('Beta: quick two')
  await until(() => texts().includes('🤖 <b>Beta</b>: Quick done.'), 'Beta answers while Alpha works')
  b.message('Alpha: second please')
  const q = (await until(() => b.of('sendMessage').find(c => /^Queued for <b>Alpha<\/b> \(1 before it\)/.test(c.body.text)), 'in its line'))!
  b.message('Alpha: third, no')
  const q2 = (await until(() => b.of('sendMessage').find(c => /^Queued for <b>Alpha<\/b> \(2 before it\)/.test(c.body.text)), 'after it'))!
  b.tap(q2.body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => b.of('editMessageText').some(c => /Taken back: not sent to Alpha/.test(c.body.text)), 'taken back')
  assert.deepEqual((await rig.rpc('aiState', { chat: `bot:${alpha.id}` })).queue, ['second please'])
  // the same words twice: Take back takes the one it's under, and the other is answered
  b.message('Alpha: second please')
  const twin = (await until(() => b.of('sendMessage').filter(c => /^Queued for <b>Alpha<\/b> \(2 before it\)/.test(c.body.text))[1], 'its twin'))!
  b.tap(q.body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => b.of('editMessageText').filter(c => /Taken back: not sent to Alpha/.test(c.body.text)).length === 2, 'the first taken back')
  assert.deepEqual((await rig.rpc('aiState', { chat: `bot:${alpha.id}` })).queue, ['second please'])
  gates.get('slow')!()
  await until(() => texts().includes('🤖 <b>Alpha</b>: Slow done.') && texts().includes('🤖 <b>Alpha</b>: Second done.'), 'both, in turn')
  b.tap(twin.body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(() => b.of('answerCallbackQuery').some(c => c.body.text === 'It went already'), 'a late tap')
  await sleep(300)
  assert.equal(texts().filter(x => x.includes('Second done.')).length, 1, 'once')
  assert.ok(!texts().some(x => /taken out of the line|third/.test(x)))
  assert.ok(!or.hits.some((h: any) => JSON.stringify(h.body.messages).includes('third, no')))
  // two questions open at once: a tap answers the one it's under
  b.message('Alpha: ask me A')
  const a = (await until(() => b.of('sendMessage').find(c => /Which A\?/.test(c.body.text)), 'Alpha asks'))!
  b.message('Beta: ask me B')
  await until(() => texts().some(x => /Which B\?/.test(x)), 'Beta asks too')
  b.tap(a.body.reply_markup.inline_keyboard[1][0].callback_data)
  await until(() => texts().includes('🤖 <b>Alpha</b>: A took a2.'), 'Alpha has its answer')
  // Laki AI: one at a time, still
  b.message('/ai')
  await until(() => texts().some(x => /^🤖 <b>Laki AI<\/b>: ask it anything/.test(x)), 'talking to it')
  b.message('laki one')
  await until(() => gates.has('laki'), 'at work')
  b.message('laki two')
  await until(() => texts().includes('Laki AI is still answering: send it once it has'), 'refused')
  gates.get('laki')!()
  await until(() => texts().some(x => x.includes('Laki done.')), 'its answer')
})

test("M47: a pushed ask answers a tap after the daemon's crash; another menu there by then: its card says so and it's pushed once; one past its day is dropped; the file holds none of its words", async t => {
  const { b, rig } = await paired(t)
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const proj = await rig.rpc('projectAdd', { path: rig.repo })
  const ask = async (name: string, text: string) => {
    const ws = await rig.rpc('wsNew', { project: proj.id, preset: 'claude', name })
    const tab = await rig.tab(ws.id)
    await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
    const n = b.of('sendMessage').length
    await rig.rpc('send', { target: tab.id, text })
    const push = (await until(() => b.of('sendMessage').slice(n).find(c => c.body.reply_markup?.inline_keyboard?.length), `${name}'s push`))!
    return { tab, push, tap: (i: number) => b.tap(push.body.reply_markup.inline_keyboard[i][0].callback_data), nonce: push.body.reply_markup.inline_keyboard[0][0].callback_data.split(':')[0] }
  }
  const same = await ask('same', 'perm bash :: rm -rf build-secret-words')
  const other = await ask('other', 'menu')
  const old = await ask('old', 'perm bash :: ls')
  const file = join(rig.data, 'phone-asks.json')
  const rows = () => JSON.parse(readFileSync(file, 'utf8')) as any[]
  await until(() => existsSync(file) && rows().length === 3 && rows().every(r => r.msg), 'kept, with their messages')
  assert.doesNotMatch(readFileSync(file, 'utf8'), /rm -rf|build-secret|Yes|don.t ask|allow/i)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const pid = rig.info().pid
  process.kill(pid, 'SIGKILL')
  await until(() => { try { process.kill(pid, 0); return false } catch { return true } }, 'the daemon gone')
  // meanwhile: one's choices are another's by now, one is past its day
  writeFileSync(file, JSON.stringify(rows().map(r => (r.k === other.nonce ? { ...r, h: 'f'.repeat(64) } : r.k === old.nonce ? { ...r, until: Date.now() - 1000 } : r))), { mode: 0o600 })
  const sent = b.of('sendMessage').length
  const polls = b.of('getUpdates').length
  await rig.start()
  const edits = (msg: number) => b.of('editMessageText').filter(c => c.body.message_id === msg).map(c => String(c.body.text))
  await until(() => edits(other.push.id!).some(x => /It moved on while Laki restarted/.test(x)) && edits(old.push.id!).some(x => /It moved on/.test(x)), 'the cards of the two say so')
  const anew = (await until(() => b.of('sendMessage').slice(sent).find(c => c.body.reply_markup?.inline_keyboard?.length), 'the changed one pushed anew'))!
  await until(() => b.of('getUpdates').length >= polls + 3, 'polling past the first batch')
  await sleep(600)
  assert.equal(b.of('sendMessage').slice(sent).filter(c => c.body.reply_markup?.inline_keyboard?.length).length, 1, 'once, and none for the other two')
  assert.deepEqual(edits(same.push.id!), [], 'the one that still asks is as it was')
  same.tap(0)
  await until(async () => /picked: Yes/.test(await rig.screen(same.tab.id)), 'the tap answered')
  await until(() => edits(same.push.id!).some(x => /claude in same is waiting for you[\s\S]*Picked: Yes/.test(x)), 'its card says what was picked')
  b.tap(anew.body.reply_markup.inline_keyboard[0][0].callback_data)
  await until(async () => /picked: Yes/.test(await rig.screen(other.tab.id)), 'the new one answers too')
})
