// X12: a trusted client with the bot scope asks a bot; its webhook hears back, signed (HMAC-SHA256 over "<ts>.<body>"):
// the answer, the vault's values scrubbed (S31: other secrets' shapes redacted too), then Done:; no bot scope: refused; botAnswer never takes a card; revoked:
// what's still trying stops at once
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, openrouter, reply, seen, sleep, until } from './helpers.ts'
import { tmp } from './tmp.ts'

test("X12: a client's bot answers reach its webhook, signed and scrubbed; Done: ends it; no scope: refused; revoked: delivery stops", async t => {
  const SECRET = 'fake-vault-value-0123456789abcdef'
  const or = await openrouter(t, [])
  const hits: { headers: Record<string, string>; body: string }[] = []
  let status = 200
  let head: Record<string, string> = {}
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    hits.push({ headers: q.headers as Record<string, string>, body })
    r.writeHead(status, head).end()
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const hook = `http://127.0.0.1:${(srv.address() as { port: number }).port}/laki`
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_TEST_WEBHOOK_LOCAL: '1', LAKI_OUTBOX_MS: '500' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  await rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', sites: ['api.github.com'], value: SECRET })

  const app = await connect(rig)
  const add = async (label: string, scopes: string, webhook?: string) => {
    const made = rig.rpc('clientAdd', { label, scopes, ...(webhook && { webhook }) })
    const ask: any = await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === label, 'the window asked')
    if (webhook) assert.equal(ask.webhook, webhook, 'the card shows where it goes')
    await app.call('clientAnswer', { req: ask.req, allow: true })
    return made
  }
  await assert.rejects(rig.rpc('clientAdd', { label: 'Plain', webhook: 'http://example.com/x' }), /https only/)
  await assert.rejects(rig.rpc('clientAdd', { label: 'Plain', webhook: 'https://u:p@example.com/x' }), /no user or password/)
  const c = await add('CI Bot', 'bot,botAnswer', hook)
  assert.equal(statSync(c.webhookSecret).mode & 0o777, 0o600)
  const secret = readFileSync(c.webhookSecret, 'utf8').trim()
  assert.match(secret, /^[0-9a-f]{64}$/)
  assert.ok(!readFileSync(join(rig.data, 'clients.json'), 'utf8').includes(secret), 'not in clients.json')
  const other = await add('Sender', 'send')
  const tokens = new Map([c.file, other.file].map(f => [f, readFileSync(f, 'utf8').trim()])) // kept: revoke removes the file
  const post = async (file: string, method: string, params: object) =>
    (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${tokens.get(file)}` }, body: JSON.stringify({ method, params }) })).json()

  // no bot scope: refused
  assert.match((await post(other.file, 'botAsk', { id: bot.id, text: 'hi' })).error, /bot/)
  assert.match((await post(other.file, 'botAnswer', { id: bot.id, ask: 'x', n: 0 })).error, /botAnswer/)

  // its answer, signed and scrubbed; the turn is the client's request, never the user's word
  const GH = 'ghp_FAKEfakeFAKEfake0123456789', BEARER = 'Bearer fake.token.0123456789abcdef' // S31: shapes of a secret not in its vault
  or.answers.push(reply({ content: `Your token is ${SECRET}. Also ${GH}, ${BEARER} ok` }))
  const r = await post(c.file, 'botAsk', { id: bot.id, text: 'what is my token?' })
  assert.equal(r.error, undefined, r.error)
  await until(() => hits.length === 1, 'the webhook heard the answer')
  const verify = (h: (typeof hits)[0]) => assert.equal(h.headers['x-laki-signature'], `sha256=${createHmac('sha256', secret).update(`${h.headers['x-laki-timestamp']}.${h.body}`).digest('hex')}`)
  verify(hits[0])
  assert.equal(hits[0].headers['x-laki-event'], 'bot.answer')
  const first = JSON.parse(hits[0].body)
  assert.deepEqual([first.type, first.bot.name], ['answer', 'Keeper'])
  assert.equal(first.text, 'Your token is [vault:GH_TOKEN]. Also ••••, Bearer •••• ok')
  assert.ok(!hits[0].body.includes(SECRET) && !hits[0].body.includes(GH) && !hits[0].body.includes('fake.token'))
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages), /CI Bot's request/)
  assert.ok(!rig.out.includes(SECRET) && !rig.out.includes(secret), 'no secret or body in daemon.log')

  // the user's own ask: not the client's, nothing to its webhook
  or.answers.push(reply({ content: 'Sure.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'mine' })
  await sleep(500)
  assert.equal(hits.length, 1)

  // a question: a card stays the user's; Done: ends it, nothing after
  or.answers.push(reply({ content: 'Done: all set.' }))
  await post(c.file, 'botAsk', { id: bot.id, text: 'finish' })
  await until(() => hits.length === 2, 'Done: heard')
  assert.equal(JSON.parse(hits[1].body).type, 'done')
  assert.equal(hits[1].headers['x-laki-event'], 'bot.done')
  or.answers.push(reply({ content: 'Later.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'more' })
  await sleep(500)
  assert.equal(hits.length, 2, 'Done: ended its following')

  // R361: down for a while, over a restart too: the answer once it's back, the same id, signed anew
  status = 503
  or.answers.push(reply({ content: 'Late.' }))
  await post(c.file, 'botAsk', { id: bot.id, text: 'late' })
  await until(() => hits.length >= 3, 'a first try')
  assert.equal(statSync(join(rig.data, 'outbox.json')).mode & 0o777, 0o600)
  await rig.stop()
  await rig.start()
  status = 200
  const before = hits.length
  await until(() => hits.length > before, 'delivered once it is back')
  const [one, two] = [hits[2], hits.at(-1)!]
  verify(two)
  assert.ok(one.headers['x-laki-id'] && one.headers['x-laki-id'] === two.headers['x-laki-id'] && one.headers['x-laki-timestamp'] !== two.headers['x-laki-timestamp'] && one.body === two.body)
  await sleep(1500)
  assert.equal(hits.length, before + 1, 'once')
  // 410: never again, and the user is told; a 429's Retry-After is kept
  const win = await connect(rig)
  status = 410
  or.answers.push(reply({ content: 'Gone.' }))
  await post(c.file, 'botAsk', { id: bot.id, text: 'gone' })
  assert.match((await seen(win, (e: any) => e.ev === 'notice' && /didn't get a bot's answer/.test(e.title), 'told') as any).text, /410/)
  status = 429, head = { 'retry-after': '30' }
  or.answers.push(reply({ content: 'Again.' }))
  const n = hits.length
  await post(c.file, 'botAsk', { id: bot.id, text: 'again' })
  await until(() => hits.length === n + 1, 'a first try')
  await until(() => /: 429; again in 30 s/.test(rig.out), 'its Retry-After')
  // revoked while its delivery waits: no try after, nothing of it left
  await rig.rpc('clientRm', { id: c.id })
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, 'outbox.json'), 'utf8')).rows, [])
  await sleep(1500)
  assert.equal(hits.length, n + 1, 'nothing more once revoked')
  assert.match((await post(c.file, 'botAsk', { id: bot.id, text: 'x' })).error, /revoked|unknown|token/i)
})

test("R361: a try is on disk before it goes, and Post it still looks from when the answer was first made: a second try knows it may be there", async t => {
  const home = tmp(t, 'outbox')
  Object.assign(process.env, { LAKI_HOME: home, LAKI_TEST_PARENT: String(process.pid) }) // outbox.ts' data folder, read as it loads
  const { outboxAdd, outboxAgain, outboxKind, outboxRow } = await import('../src/daemon/outbox.ts')
  const kept: number[] = []
  outboxKind('github', { wanted: () => true, told: () => {}, send: async r => (kept.push(JSON.parse(readFileSync(join(home, 'outbox.json'), 'utf8')).rows[0].tries), r.tries === 1 ? { end: '401' } : 'sent') })
  outboxAdd({ id: 'r1', kind: 'github', to: 'p#1', where: {}, text: 'x' })
  await until(() => outboxRow('r1')?.failed, 'given up')
  const r = outboxRow('r1')!
  const made = (r.made -= 3600e3)
  outboxAgain(r)
  await until(() => !outboxRow('r1'), 'sent')
  assert.deepEqual([kept, r.first], [[1, 2], made])
})
