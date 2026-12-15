// X12: a bot as an address for apps outside Laki. A trusted client with the bot scope asks a bot (botAsk: its turn is
// "<client>'s request", never the user's word); with botAnswer it answers a bot's plain question (never a card: those
// act, and stay the user's). A client added with a webhook (an https URL) hears back, signed: the request's answer, then
// the bot's later questions and its Done: line (the end of its following). Each body runs through the bot's vault scrub
// (botVault.ts) and is signed with HMAC-SHA256 as inbound.ts checks Laki's own: X-Laki-Timestamp and
// X-Laki-Signature: sha256=<hmac(secret, "<ts>." + body)>. The secret is Laki's (made at add or rotate): kept through
// keychain.ts (the Keychain, else a 0600 file), and written once beside the client's token (<id>.webhook, 0600) for the
// app to read; never in state.json, clients.json or a log. Sent through netAddr.ts fetchPublic (https, the name's every
// address public), 3 tries more with backoff; daemon.log gets the status or the error only, never the body. Revoking the
// client drops what's queued and aborts what's in flight.
// ponytail: who hears a bot is memory only (a restart forgets: the app asks again); one bot heard by several clients each
// gets every later line
import { createHmac, randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { AiMsg } from '../shared/types.ts'
import { botIdOf, findBot } from './bots.ts'
import { scrub } from './botVault.ts'
import { redact } from './share.ts'
import { clientWho } from './clients.ts'
import { dir, inRig } from './dir.ts'
import { log } from './core.ts'
import { keyRead, keyWrite } from './keychain.ts'
import { fetchPublic } from './netAddr.ts'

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

// who hears each bot: a client that asked it, until its Done: (or it's revoked); request: the turn it asked for
const hears = new Map<string, Map<string, { url: string; at: number }>>()
const inFlight = new Map<string, Set<AbortController>>()
export function clientAsked(client: string, bot: string) {
  const c = clientWho(client) as { webhook?: string } | undefined
  if (!c?.webhook) return
  ;(hears.get(bot) ?? (m => (hears.set(bot, m), m))(new Map())).set(client, { url: c.webhook, at: Date.now() })
}
// revoked: nothing more to it, and what's on its way stops
export function clientGone(client: string) {
  for (const m of hears.values()) m.delete(client)
  for (const a of inFlight.get(client) ?? []) a.abort()
  inFlight.delete(client)
  hookSecretSet(client, false)
}
type Kind = 'answer' | 'ask' | 'done'
// a bot chat's turn ended (ai.ts aiAsk): its answer to the client's own request; later turns only a question or Done:
export function clientBotTurn(chat: string, text: string, ask: AiMsg['ask'] | undefined, request?: string) {
  const bot = botIdOf(chat)
  const to = bot ? hears.get(bot) : undefined
  if (!bot || !to?.size) return
  const kind: Kind = ask ? 'ask' : /^\s*Done:/i.test(text) ? 'done' : 'answer'
  for (const [client, h] of to) {
    if (kind === 'answer' && request !== client) continue // a wake-up's line: not its business
    if (kind === 'done') to.delete(client)
    void deliver(client, h.url, bot, kind, text, ask)
  }
}
const BACKOFF = () => (inRig() && Number(process.env.LAKI_WEBHOOK_BACKOFF_MS)) || 2000
async function deliver(client: string, url: string, botId: string, kind: Kind, text: string, ask: AiMsg['ask'] | undefined) {
  let b
  try {
    b = findBot(botId)
  } catch {
    return
  }
  const body = JSON.stringify({ type: kind, bot: { id: b.id, name: b.name }, text: redact(scrub(b, text)), ...(ask && { ask: { id: ask.id, options: ask.options.map(o => redact(scrub(b, o))), card: !!ask.act || !!ask.questions } }), at: Date.now() })
  const ctl = new AbortController()
  const mine = inFlight.get(client) ?? (s => (inFlight.set(client, s), s))(new Set<AbortController>())
  mine.add(ctl)
  try {
    for (let n = 0; n < 4 && !ctl.signal.aborted; n++) {
      if (n) await new Promise(ok => setTimeout(ok, BACKOFF() * 4 ** (n - 1)))
      const secret = keyRead(keyName(client), keyFile(client))
      if (!secret || ctl.signal.aborted || !clientWho(client)) return // revoked meanwhile
      const ts = String(Date.now())
      const headers = { 'content-type': 'application/json', 'user-agent': 'Laki', 'x-laki-event': `bot.${kind}`, 'x-laki-timestamp': ts, 'x-laki-signature': `sha256=${createHmac('sha256', secret).update(`${ts}.`).update(body).digest('hex')}` }
      try {
        const signal = AbortSignal.any([ctl.signal, AbortSignal.timeout(15_000)])
        const r = local() ? await fetch(url, { method: 'POST', headers, body, signal }) : await fetchPublic(url, { method: 'POST', headers, body, signal })
        void r.body?.cancel()
        if (r.ok) return
        log(`client webhook ${client}: ${r.status}${n < 3 ? ', again' : ', given up'}`)
      } catch (e) {
        if (ctl.signal.aborted) return
        log(`client webhook ${client}: ${(e as Error).message.slice(0, 120)}${n < 3 ? ', again' : ', given up'}`)
      }
    }
  } finally {
    mine.delete(ctl)
  }
}
