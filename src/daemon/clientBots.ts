// X12: a bot as an address for apps outside Laki. A trusted client with the bot scope asks a bot (botAsk: its turn is
// "<client>'s request", never the user's word); with botAnswer it answers a bot's plain question (never a card: those
// act, and stay the user's). A client added with a webhook (an https URL) hears back, signed: the request's answer, then
// the bot's later questions and its Done: line (the end of its following). Each body runs through the bot's vault scrub
// (botVault.ts) and is signed with HMAC-SHA256 as inbound.ts checks Laki's own: X-Laki-Timestamp and
// X-Laki-Signature: sha256=<hmac(secret, "<ts>." + body)>. The secret is Laki's (made at add or rotate): kept through
// keychain.ts (the Keychain, else a 0600 file), and written once beside the client's token (<id>.webhook, 0600) for the
// app to read; never in state.json, clients.json or a log. Sent through netAddr.ts fetchPublic (https, the name's every
// address public), through the outbox (outbox.ts, R361: again for a day, in order, the same X-Laki-Id each time; who hears
// a bot is kept there too); daemon.log gets the status or the error only, never the body. Revoking the client drops
// what's queued and aborts what's in flight.
// ponytail: one bot heard by several clients: each gets every later line
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { AiMsg } from '../shared/types.ts'
import { botIdOf, findBot } from './bots.ts'
import { scrub } from './botVault.ts'
import { redact } from './share.ts'
import { clientWho } from './clients.ts'
import { dir, inRig } from './dir.ts'
import { alertShow } from './alerts.ts'
import { log } from './core.ts'
import { keyRead, keyWrite } from './keychain.ts'
import { fetchPublic } from './netAddr.ts'
import { outboxAdd, outboxDrop, outboxKind, outCut, outEnds, outHears, outHearsKeep } from './outbox.ts'

const keyName = (id: string) => `client-webhook-${id}`
const keyFile = (id: string) => join(dir, 'clients', `${id}.webhook-key`) // keychain.ts' own fallback (no Keychain)
export const hookFile = (id: string) => join(dir, 'clients', `${id}.webhook`) // the app's copy, as its token's
// the tests' daemon may send to a fake on this Mac over http (never the app's: inRig)
const local = () => inRig() && process.env.LAKI_TEST_WEBHOOK_LOCAL === '1'
export function hookUrlOf(v: unknown): string | null | undefined {
  if (v === undefined) return undefined
  if (v === null || v === '' || v === 'none') return null
  const u = String(v).trim()
  if (!URL.canParse(u)) throw new Error(`--webhook ${u}: an https URL`)
  const url = new URL(u)
  if (url.protocol !== 'https:' && !(local() && url.protocol === 'http:' && url.hostname === '127.0.0.1')) throw new Error(`--webhook ${u}: https only`)
  if (url.username || url.password) throw new Error('--webhook: no user or password in the URL (the signature proves it is Laki)')
  return url.toString()
}
// a client added or rotated with a webhook: a new secret, Laki's copy and the app's; none: both gone
export function hookSecretSet(id: string, on: boolean) {
  if (!on) return void (keyWrite(keyName(id), keyFile(id), ''), rmSync(hookFile(id), { force: true }))
  const secret = randomBytes(32).toString('hex')
  keyWrite(keyName(id), keyFile(id), secret)
  writeAtomic(hookFile(id), `${secret}\n`, 0o600)
}

// who hears each bot: a client that asked it, until its Done: (or it's revoked); kept with what waits for it (outbox.ts)
export function clientAsked(client: string, bot: string) {
  const c = clientWho(client) as { webhook?: string } | undefined
  if (!c?.webhook) return
  ;(outHears()[bot] ??= {})[client] = Date.now()
  outHearsKeep()
}
// revoked: nothing more to it, and what's on its way stops
export function clientGone(client: string) {
  for (const m of Object.values(outHears())) delete m[client]
  outHearsKeep()
  outboxDrop(r => r.kind === 'client' && r.where.client === client)
  hookSecretSet(client, false)
}
type Kind = 'answer' | 'ask' | 'done'
// a bot chat's turn ended (ai.ts aiAsk): its answer to the client's own request; later turns only a question or Done:
export function clientBotTurn(chat: string, text: string, ask: AiMsg['ask'] | undefined, request?: string) {
  const bot = botIdOf(chat)
  const to = bot ? outHears()[bot] : undefined
  if (!bot || !to) return
  const kind: Kind = ask ? 'ask' : /^\s*Done:/i.test(text) ? 'done' : 'answer'
  for (const client of Object.keys(to)) {
    if (kind === 'answer' && request !== client) continue // a wake-up's line: not its business
    if (kind === 'done') delete to[client]
    deliver(client, bot, kind, text, ask)
  }
}
function deliver(client: string, botId: string, kind: Kind, text: string, ask: AiMsg['ask'] | undefined) {
  let b
  try {
    b = findBot(botId)
  } catch {
    return
  }
  const body = JSON.stringify({ type: kind, bot: { id: b.id, name: b.name }, text: outCut(redact(scrub(b, text))), ...(ask && { ask: { id: ask.id, options: ask.options.map(o => redact(scrub(b, o))), card: !!ask.act || !!ask.questions } }), at: Date.now() })
  outboxAdd({ id: randomUUID(), kind: 'client', to: client, where: { client, event: kind }, text: body })
}
const hookOf = (client: string) => (clientWho(client) as { webhook?: string } | undefined)?.webhook
outboxKind('client', {
  wanted: r => !!hookOf(r.where.client),
  async send(r, stop) {
    const client = r.where.client
    const url = hookOf(client)
    const secret = keyRead(keyName(client), keyFile(client))
    if (!url || !secret) return { again: 'its secret or address is missing' }
    const ts = String(Date.now()) // R361: fresh each try, and the same id: the app takes the second for the first
    const headers = { 'content-type': 'application/json', 'user-agent': 'Laki', 'x-laki-event': `bot.${r.where.event}`, 'x-laki-id': r.id, 'x-laki-timestamp': ts, 'x-laki-signature': `sha256=${createHmac('sha256', secret).update(`${ts}.`).update(r.text).digest('hex')}` }
    const signal = AbortSignal.any([stop, AbortSignal.timeout(15_000)])
    const a = await (local() ? fetch(url, { method: 'POST', headers, body: r.text, signal }) : fetchPublic(url, { method: 'POST', headers, body: r.text, signal }))
    void a.body?.cancel()
    if (a.ok) return 'sent'
    if (outEnds(a.status)) return { end: `${a.status}` }
    const after = a.headers.get('retry-after')
    return { again: `${a.status}`, ...(after && { after: Math.min(24 * 3600e3, Math.max(0, /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()) || 0) }) }
  },
  told: r => {
    const c = clientWho(r.where.client) as { label?: string } | undefined
    void Promise.resolve(alertShow({ title: `${c?.label ?? 'An app'} didn't get a bot's answer`, text: `Its webhook: ${r.failed}. The answer is in the bot's chat.` }, 'notice', 'Laki')).catch(e => log(`outbox: no notice (${(e as Error).message})`))
  },
})
