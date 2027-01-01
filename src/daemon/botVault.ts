// A bot's vault (Part 4 of Bots): tokens and keys no AI ever sees. Each secret is a Keychain item `bot:<id>:<NAME>`
// (keychain.ts keyWriteSafe: wrapped by the app while its window is open), or a 0600 file in <bot>/.vault where the
// Keychain isn't used; Bot.vault holds its names, notes and sites only. Only Laki's window writes or removes one
// (botVaultSet, botVaultRm: main.ts' call() and GATES), typed in a masked field (Settings › Vault, or the card
// laki_bot_vault_ask puts in its chat). The bot gets names (laki_bot_vault) and laki_bot_http, where the daemon fills
// in `{{vault:NAME}}` for that secret's sites only, and scrubs each of its values out of the answer.
// ponytail: where the Keychain isn't used, a CLI's own Read at Laki only could reach a .vault file (Ask me and Full
// can't: their sandbox reads none of the bot's folder but its artifacts)
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { now } from '../shared/clock.ts'
import type { Bot, HealthRow } from '../shared/types.ts'
import { aiCard, aiTurn } from './ai.ts'
import { botAct } from './botActs.ts'
import { botDir, botMemo, findBot, turnChat } from './bots.ts'
import { changed, log, save, state } from './core.ts'
import { botVaultLog, vaultUsed, vaultUses } from './vaultLog.ts'
import { keyFiles, keyRead, keysLocked, keyState, keysWhere, keyWrite, keyWriteSafe } from './keychain.ts'
import { MAX_TEXT } from './files.ts'
import { fetchPublic, loopHost, ownPorts } from './netAddr.ts'

export const VAULT_MAX = 20
const NAME = /^[A-Z][A-Z0-9_]{0,63}$/
const SITE = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/
const VALUE_MAX = 16 << 10
const HTTP_MS = 30e3
const REDIRECTS = 3
export const VAULT_REF = /\{\{vault:([A-Z][A-Z0-9_]{0,63})\}\}/g
export const HAS_REF = /\{\{\s*vault:/i

const item = (b: Bot, name: string) => `bot:${b.id}:${name}`
export const vaultNames = (st?: { bots?: Bot[] }) => (Array.isArray(st?.bots) ? st.bots : []).flatMap(b => (Array.isArray(b?.vault) ? b.vault : []).map(v => item(b, String(v?.name)))) // R2: main.ts' kcWarm (state.json as read: never a throw at start)
const fileOf = (b: Bot, name: string) => join(botDir(b.id), '.vault', name)
export const valueOf = (b: Bot, name: string) => keyRead(item(b, name), fileOf(b, name))
// R365: why one has no value now, as its bot is told
const stateOf = (b: Bot, name: string) => keyState(item(b, name), fileOf(b, name))
const NO_VALUE = {
  missing: 'has no value on this Mac (its secrets never go in a backup): ask the user for it (laki_bot_vault_ask)',
  locked: "can't be read now: Laki's window isn't open to unlock it. Try again once it is",
  unknown: "can't be read now: the Keychain didn't answer. Try again in a minute",
} as const
// its vault's names with no value here, each bot's (dataBackup.ts restoreSaid's, after a restore)
export const vaultMissing = () => (state.bots ?? []).flatMap(b => (l => (l.length ? [{ bot: b, names: l }] : []))((b.vault ?? []).filter(v => stateOf(b, v.name) === 'missing').map(v => v.name)))
// an address of this Mac's, one of Laki's own servers', and whether a secret may go to one (its sites; this Mac's by port)
export const isLocal = (u: URL) => loopHost(u.hostname)
export const isLakis = (u: URL) => isLocal(u) && ownPorts().includes(Number(u.port || (u.protocol === 'https:' ? 443 : 80)))
export const siteFor = (v: { sites: string[] }, u: URL) => v.sites.includes(u.host.toLowerCase()) || (!isLocal(u) && v.sites.includes(u.hostname))
keyFiles(() => (state.bots ?? []).flatMap(b => (b.vault ?? []).map(v => [item(b, v.name), fileOf(b, v.name)] as [string, string]))) // keychain.ts keySweep's
const sitesOf = (v: unknown) => {
  const list = (Array.isArray(v) ? v : String(v ?? '').split(/[\s,]+/)).map(s => String(s).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean)
  if (!list.length) throw new Error('the sites it may go to (api.github.com): at least one')
  const bad = list.find(s => !SITE.test(s))
  if (bad) throw new Error(`not a site: ${bad} (a host, like api.github.com)`)
  const bare = list.find(s => !/:\d+$/.test(s) && URL.canParse(`http://${s}`) && isLocal(new URL(`http://${s}`)))
  if (bare) throw new Error(`${bare} with its port (${bare}:3000): this Mac's sites go by port`)
  return [...new Set(list)].slice(0, 20)
}

// A341: a day as typed (2027-01-31): its end; '' or unset: none
const DAY = 86400_000
function endsOf(v: unknown): number | undefined {
  const s = String(v ?? '').trim()
  if (!s) return undefined
  const at = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T23:59:59`).getTime() : NaN
  if (!Number.isFinite(at)) throw new Error('when it ends: a day, 2027-01-31')
  return at
}
// the window's: a secret added or replaced (its value never logged, never in the view); ends alone (no value): its day
// body: May go in the body, ticked (main.ts' call(): the window's alone, so never the bot's own word)
export async function botVaultSet(o: { id?: string; name?: string; note?: string; sites?: unknown; value?: string; body?: unknown; ends?: unknown }) {
  const b = findBot(o.id)
  const name = String(o.name ?? '').trim()
  if (!NAME.test(name)) throw new Error('a name like GITHUB_TOKEN: capitals, digits and _')
  const value = String(o.value ?? '').trim()
  const was = b.vault?.find(v => v.name === name)
  const ends = endsOf(o.ends) // a new value with none: the old one's day goes with it
  if (was && !value && o.ends !== undefined) {
    ends ? (was.ends = ends) : delete was.ends
    save()
    changed()
    return { name, where: keysWhere() }
  }
  if (!value || value.length > VALUE_MAX || /[\r\n]/.test(value)) throw new Error('its value: one line, 16 KB at most')
  if (value.length < 4) throw new Error('its value: 4 characters at least (a shorter one could never be masked in what the bot reads)') // S76: scrubOne skips them
  const sites = sitesOf(o.sites)
  if (!was && (b.vault?.length ?? 0) >= VAULT_MAX) throw new Error(`${VAULT_MAX} secrets at most: delete one first`)
  await keyWriteSafe(item(b, name), fileOf(b, name), value)
  const v = { name, ...(String(o.note ?? '').trim() && { note: String(o.note).trim().slice(0, 200) }), sites, at: now(), ...(o.body === true && { body: true as const }), ...(ends && { ends }) }
  b.vault = [...(b.vault ?? []).filter(x => x.name !== name), v]
  save()
  changed()
  return { name, where: keysWhere() }
}
export function botVaultRm(o: { id?: string; name?: string }) {
  const b = findBot(o.id)
  const name = String(o.name ?? '')
  if (!b.vault?.some(v => v.name === name)) throw new Error(`no secret ${name} in ${b.name}'s vault`)
  keyWrite(item(b, name), fileOf(b, name), '')
  b.vault = b.vault.filter(v => v.name !== name)
  if (!b.vault.length) delete b.vault
  save()
  changed()
  return { removed: name }
}
// a bot deleted (bots.ts botRm, before its folder goes to the Trash): every item and file of its vault gone
export function vaultDrop(b: Bot) {
  for (const v of b.vault ?? []) keyWrite(item(b, v.name), fileOf(b, v.name), '')
  const d = join(botDir(b.id), '.vault')
  if (existsSync(d)) rmSync(d, { recursive: true, force: true })
}
// laki_bot_vault (its own) and Settings › Vault (the window's): names, notes, sites and May go in the body; never a value
export function botVault(o: { id?: string; bot?: string }) {
  const b = findBot(o.bot ?? o.id)
  const used = vaultUses(b.id) // S14, S112: Settings › Vault's last use and count
  const no = (name: string) => (s => s !== 'ok' && { state: s, ...(o.bot && { why: NO_VALUE[s] }) })(stateOf(b, name)) // R365
  return { secrets: (b.vault ?? []).map(({ name, note, sites, at, body, ends, refused }) => ({ name, ...no(name), ...(note && { note }), sites, at, ...(body && { body }), ...(ends && { ends }), ...(refused && { refused }), ...used[name] })), where: keysWhere() }
}

// laki_bot_vault_ask: a masked card in its chat (Ai.tsx: the value typed there goes to botVaultSet, the window's, with
// May go in the body as the user ticks it there: never the bot's word); the bot hears only Saved or Not saved
export function botVaultAsk(o: { bot?: string; botChat?: string; name?: string; note?: string; sites?: unknown }) {
  if (typeof o.bot !== 'string' || !o.bot) throw new Error("only in a bot's chat")
  const b = findBot(o.bot)
  const name = String(o.name ?? '').trim()
  if (!NAME.test(name)) throw new Error('a name like GITHUB_TOKEN: capitals, digits and _')
  const sites = sitesOf(o.sites)
  const note = String(o.note ?? '').trim().slice(0, 200)
  return aiCard(turnChat(b.id, o.botChat), `${b.name} asks for a secret, ${name}${note ? ` (${note})` : ''}, for ${sites.join(', ')}. Type it here: it goes to its vault, never to the AI.`, ['Save', "Don't save"], { kind: 'vault', id: b.id, label: name, text: JSON.stringify({ name, ...(note && { note }), sites }) })
}
// its Save (aiAnswer): the window saved it since the card came
export const vaultSaved = (id: string, name: string, since: number) => !!state.bots?.find(b => b.id === id)?.vault?.some(v => v.name === name && v.at >= since)

// A341: what a site said of the secrets a request carried: 401, or 403 twice running (one may be about that page alone): refused,
// kept till a new value or a 2xx there. Never a 404 (GitHub's for what a token can't see). began: a value typed since isn't the one it saw
const no403 = new Map<string, number>() // <bot>:<name>:<host>: 403s in a row, in memory
export function vaultHeard(b: Bot, names: Iterable<string>, host: string, status: number, began: number): string[] {
  const out: string[] = []
  let moved = false
  for (const v of b.vault ?? []) {
    if (![...names].includes(v.name) || v.at > began) continue
    const k = `${b.id}:${v.name}:${host}`
    const n = status === 403 ? (no403.get(k) ?? 0) + 1 : 0
    n ? no403.set(k, n) : no403.delete(k)
    if (status === 401 || n > 1) {
      if (v.refused?.host !== host) (v.refused = { at: now(), host, status }), (moved = true)
      out.push(v.name)
    } else if (status >= 200 && status < 300 && v.refused?.host === host) delete v.refused, (moved = true)
  }
  if (moved) save(), changed()
  return out
}
// Settings' Needs attention (health.ts): a secret refused (a bot that's off isn't asking), and one that ends within 14 days
export const vaultRows = (at = now()): HealthRow[] =>
  (state.bots ?? []).flatMap(b => (b.vault ?? []).flatMap((v): HealthRow[] => {
    const row = { section: 'security', link: `laki://bots/${encodeURIComponent(b.id)}?tab=vault` }
    const left = v.ends === undefined ? Infinity : Math.max(0, Math.floor((v.ends - at) / DAY))
    if (v.refused && !b.off && state.settings?.bots) return [{ id: `vault:${b.id}:${v.name}:no:${v.refused.at}`, what: `${v.refused.host} refused ${b.name}'s ${v.name} (${v.refused.status}): it ended, or was taken back. Put a new one in its vault`, ...row }]
    return left > 14 ? [] : [{ id: `vault:${b.id}:${v.name}:ends:${Math.ceil(left / 7)}:${v.ends}`, what: `${b.name}'s ${v.name} ${at > v.ends! ? 'has ended' : left ? `ends in ${left} day${left === 1 ? '' : 's'}` : 'ends today'}: put a new one in its vault`, ...row }]
  }))

// laki_bot_http: a request Laki makes itself, to its vault's sites only (on the internet: fetchPublic, each name's every
// address checked, then that one connected to, so no name that resolves to this Mac, a LAN, link-local or a cloud's
// metadata address; this Mac's by its port, listed so, never Laki's own: the daemon's, the sandbox proxy's, the webhooks'); {{vault:NAME}} in a header filled in where that
// secret's sites hold the host, in the body only for one the user let go there (body: a site that echoes what it's sent,
// a gist or an issue, would publish it); https (http for this Mac); a redirect only to where the same holds; the
// answer capped and each of its values swapped for [vault:NAME]
// W119: the names a routine's turn asks to send (allowed there, sent or locked), kept on its task: its next run waits for
// one that's locked (schedule.ts needed, by vaultLocked), as an agent's task waits for its env's
const USED_MAX = 20
function routineUses(b: Bot, chat: string | undefined, names: Set<string>) {
  const memo = names.size ? botMemo(b.id, chat) : undefined
  const s = memo?.kind === 'routine' ? state.schedules?.find(x => x.id === memo.ref && x.askBot === b.id) : undefined
  const more = s && [...names].filter(n => !s.vaultUsed?.includes(n))
  if (more?.length) (s!.vaultUsed = [...(s!.vaultUsed ?? []), ...more].slice(-USED_MAX)), save()
}
// those of a bot's names that are locked now: each read first (keysLocked has only what was read since the daemon started)
export const vaultLocked = (id: string, names: string[]) =>
  (b => (b?.vault ?? []).filter(v => names.includes(v.name) && (valueOf(b!, v.name), keysLocked().includes(item(b!, v.name)))).map(v => item(b!, v.name)))(state.bots?.find(x => x.id === id))
export async function botHttp(o: { bot?: string; botChat?: string; method?: string; url?: string; headers?: Record<string, unknown>; body?: string }) {
  if (typeof o.bot !== 'string' || !o.bot) throw new Error("only in a bot's chat")
  const b = findBot(o.bot)
  const { signal, own } = aiTurn(turnChat(b.id, o.botChat)) // Stop ends it; A94: its own chat's, a thread's or a lane's, read once: it may have ended by the time the answer comes
  const method = String(o.method ?? 'GET').toUpperCase()
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(method)) throw new Error('method: GET, POST, PUT, PATCH, DELETE or HEAD')
  const headers = Object.fromEntries(Object.entries(o.headers && typeof o.headers === 'object' ? o.headers : {}).map(([k, v]) => [String(k), String(v)]))
  const body = o.body === undefined || method === 'GET' || method === 'HEAD' ? undefined : String(o.body)
  if (body && body.length > 1 << 20) throw new Error('a body of 1 MB at most')
  const refs = (list: string[]) => list.flatMap(s => [...s.matchAll(VAULT_REF)].map(m => m[1]))
  const used = new Set([...refs(Object.values(headers)), ...refs([body ?? ''])])
  // S14: one with a secret named anywhere (the address too) goes in its Activity, sent or refused: its method, host and
  // path (no query or hash), the names, the status or why not, its redirects; scrubbed of every secret's three forms
  const named = [...new Set([...used, ...refs([String(o.url ?? ''), ...Object.keys(headers)])])]
  let hops = 0
  // S76: the values this request carries (fill's), masked as well as the vault's now: a key replaced while it waits is
  // the old value in its answer. In memory for this call only
  const filled = new Map<string, string>()
  const all = (text: string) => [...filled].reduce((t, [n, v]) => scrubOne(n, v, t), scrub(b, text))
  const audit = (status: number | 'refused', at: string, why?: string) => {
    if (!named.length) return
    const u = URL.canParse(at) ? new URL(at) : undefined
    const http = { method, host: all(u?.host ?? ''), path: all(u?.pathname ?? ''), names: named, status, ...(why && { why: all(why).slice(0, 200) }), redirects: hops }
    const at1 = Date.now() // the same in both
    botAct(b.id, { at: at1, kind: 'vault-http', label: `${method} ${http.host}${http.path} with ${named.join(', ')}: ${status === 'refused' ? `refused, ${http.why}` : status}${hops ? ` (${hops} redirect${hops === 1 ? '' : 's'})` : ''}`, origin: own ? 'your message' : 'on its own', http })
    try {
      vaultUsed(b.id, http, own ? 'your message' : 'on its own', at1) // S112: kept apart from its Activity
    } catch (e) {
      log(`bot ${b.id}: a vault request not in its vault's log: ${all((e as Error).message)}`) // as its Activity's: never the request's error
    }
  }
  const began = now()
  let last = String(o.url ?? '')
  const r = await httpGo().catch((e: Error) => {
    audit('refused', last, e.message)
    throw new Error(all(e.message)) // S76: a fetch error may carry a value
  })
  try {
    audit(r.status, last)
  } catch (e) {
    log(`bot ${b.id}: a vault request not in its Activity: ${all((e as Error).message)}`) // A94: it was sent: never an error to try again
  }
  return r
  async function httpGo() {
    if ([...Object.keys(headers), String(o.url ?? '')].some(s => HAS_REF.test(s))) throw new Error('a secret goes in a header or the body, never the address')
    for (const n of used) if (!b.vault?.some(v => v.name === n)) throw new Error(`no secret ${n} in its vault: the user adds it (Settings › Vault)`)
    for (const n of new Set(refs([body ?? '']))) if (!b.vault!.find(v => v.name === n)!.body) throw new Error(`${n} goes in a header only, not the body: the user allows it there (Settings › Vault › May go in the body)`)
    const check = (raw: string) => {
      let u: URL
      try {
        u = new URL(raw)
      } catch {
        throw new Error(`not an address: ${raw}`)
      }
      const host = u.host.toLowerCase()
      const local = isLocal(u)
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error('https only (http for this Mac)')
      if (local && !u.port) throw new Error(`${u.hostname} with its port: this Mac's sites go by port`)
      if (isLakis(u)) throw new Error(`${host} is Laki's own: never a bot's site`)
      const allowed = (v: NonNullable<Bot['vault']>[number]) => siteFor(v, u)
      if (!b.vault?.some(allowed)) throw new Error(local && b.vault?.some(v => v.sites.includes(u.hostname)) ? `${host}: its vault lists ${u.hostname} without a port, and this Mac's sites go by port: the user lists ${host} (Settings › Vault)` : `${u.hostname} is none of its vault's sites: the user lists them (Settings › Vault)`)
      for (const n of used) if (!allowed(b.vault!.find(v => v.name === n)!)) throw new Error(`${n} is not for ${u.hostname}: its sites are ${b.vault!.find(v => v.name === n)!.sites.join(', ')}`)
      return u
    }
    routineUses(b, o.botChat, used)
    const fill = (s: string) => s.replace(VAULT_REF, (_, n: string) => {
      const v = valueOf(b, n)
      if (!v) throw new Error(`${n} ${NO_VALUE[(s => (s === 'ok' ? 'unknown' : s))(stateOf(b, n))]}`)
      filled.set(n, v)
      return v
    })
    let url = check(last)
    let sent: { method: string; headers: Record<string, string>; body?: string } = { method, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, fill(v)])), ...(body !== undefined && { body: fill(body) }) }
    const ctl = AbortSignal.any([AbortSignal.timeout(HTTP_MS), ...(signal ? [signal] : [])])
    let r: Response
    for (let hop = 0; ; hop++) {
      r = isLocal(url) ? await fetch(url, { ...sent, redirect: 'manual', signal: ctl }) : await fetchPublic(url.toString(), { ...sent, signal: ctl }) // no redirect followed by either: each hop checked here
      const to = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
      if (!to) break
      await r.body?.cancel()
      if (hop >= REDIRECTS) throw new Error(`more than ${REDIRECTS} redirects`)
      try {
        hops++
        last = new URL(to, url).toString()
        url = check(last)
      } catch (e) {
        throw new Error(`a redirect off its site, not followed: ${all((e as Error).message)}`) // its Location may echo a value
      }
      // a 303, or a 301 or 302 after a POST: on as a GET, without the body (as a browser does)
      if (sent.method !== 'HEAD' && (r.status === 303 || ((r.status === 301 || r.status === 302) && sent.method === 'POST'))) sent = { method: 'GET', headers: sent.headers }
    }
    const text = sent.method === 'HEAD' ? '' : await capped(r, MAX_TEXT)
    const slow = r.status === 403 && (r.headers.has('retry-after') || r.headers.get('x-ratelimit-remaining') === '0') // GitHub's rate limit is a 403 too: nothing wrong with the secret
    const no = vaultHeard(b, new Set([...refs(Object.values(headers)), ...(sent.body === undefined ? [] : refs([body ?? '']))]), url.host, slow ? 429 : r.status, began)
    return { ...(no.length && { note: `${url.host} refused ${no.join(', ')}. It's on the user's Needs attention list (Laki's Settings) to replace: don't try it again until they have` }), status: r.status, url: all(url.toString()), type: all(r.headers.get('content-type') ?? ''), body: all(text), via: `${sent.method} ${url.host}${used.size ? ` with ${[...used].join(', ')}` : ''}` }
  }
}
// an answer read only as far as it's kept (a huge one never fills the daemon's memory): max characters, 4 bytes each at most
async function capped(r: Response, max: number) {
  const rd = r.body?.getReader()
  if (!rd) return ''
  const parts: Uint8Array[] = []
  let n = 0
  while (n < max * 4) {
    const { done, value } = await rd.read()
    if (done) break
    parts.push(value)
    n += value.length
  }
  await rd.cancel().catch(() => undefined) // the rest unread: nothing to tell
  return Buffer.concat(parts).toString('utf8').slice(0, max)
}
// each of its values out of what the model sees; one secret's: as it is, and as a JSON string, a URL or base64 would carry it
export function scrub(b: Bot, text: string) {
  for (const v of b.vault ?? []) text = scrubOne(v.name, valueOf(b, v.name), text)
  return text
}
export function scrubOne(name: string, val: string | undefined, text: string) {
  if (!val || val.length < 4) return text
  for (const form of new Set([val, JSON.stringify(val).slice(1, -1), encodeURIComponent(val), Buffer.from(val).toString('base64')])) text = text.split(form).join(`[vault:${name}]`)
  return text
}

// main.ts' api: botVault (its own, or the window's), botVaultSet and botVaultRm (the window's alone: call()), botVaultAsk
// and botHttp (its own)
export const vaultApi = { botVault, botVaultLog, botVaultSet, botVaultRm, botVaultAsk, botHttp }
