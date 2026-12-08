// The daemon's sockets and sealed calls guarded (out of main.ts): a sealed /rpc's salt once (saltOf, saltKeep, on disk in
// e2e-salts.json) and an address's failed ones (sealedFailed); a refused WebSocket logged once a minute (refusedWs, L15);
// paired devices' sockets (devSocks, closed as revoked), a passkey device's lock (D6: lock, unlocked, idleLock, lockOk),
// remote access's sockets (farSocks, closed as it stops). main.ts' upgrade and /rpc keep the checks themselves
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { noticesTo } from './alerts.ts'
import * as core from './core.ts'
import { dir } from './dir.ts'
import * as phoneMod from './phone.ts'
import { subOk } from './push.ts'
import * as remoteMod from './remote.ts'
import * as ticks from './ticks.ts'
import { widgetAsks } from './widgets.ts'

const log = (...a: unknown[]) => core.log(...a)
// S14: a sealed /rpc's salt (16 bytes, base64), once: one seen in the last 10 minutes is a replay; its body's at (when the
// page sealed it) within 5 minutes of now, so one older than the salts kept is refused too. A salt is kept only once its
// call opened with the page's key and its at passed (saltKeep): the tunnel sees the bearer and this header, and junk
// from it never fills the map. While its body streams it's reserved (saltsBusy): two copies in flight can't both pass.
// None younger than 2 × SEALED_AGE is dropped: full, a call is refused (503). A restart forgets none: they're kept in
// <data>/e2e-salts.json (0600), a line `<salt> <ms>` appended for each (a call costs one short write, not the whole map);
// compacted (rewritten whole, the old ones out) as the daemon starts, every COMPACT_MS and each COMPACT_LINES appends.
// The file of before (one JSON object) is read too, and rewritten as lines at the start. Not "refuse an at before this
// daemon's start": a phone whose clock is a minute behind would be refused for a minute after every start
export const SEALED_AGE = 300e3
const SALTS_MAX = 20000
const SALTS_FILE = join(dir, 'e2e-salts.json')
const COMPACT_MS = 600e3
const COMPACT_LINES = 1000
// the file's salts, oldest first; only whole lines (one cut short by a crash is no salt: its call never ran). clean:
// lines can be appended to it as it is (empty, or every line ended), not a JSON object or a line cut short
function saltsRead(text: string, now = Date.now()): { seen: [string, number][]; clean: boolean } {
  const got = new Map<string, number>()
  if (text.startsWith('{')) {
    try {
      for (const [k, at] of Object.entries(JSON.parse(text) as Record<string, unknown>)) if (typeof at === 'number') got.set(k, at)
    } catch {} // ponytail: a broken file of before forgets its salts, as readJson did
  } else for (const l of text.split('\n').slice(0, -1)) (m => m && got.set(m[1], Number(m[2])))(/^(\S+) (\d+)$/.exec(l))
  const seen = [...got].filter(e => now - e[1] <= 2 * SEALED_AGE).sort((a, b) => a[1] - b[1])
  return { seen, clean: text === '' || (!text.startsWith('{') && text.endsWith('\n')) }
}
const saltsText = (() => {
  try {
    return readFileSync(SALTS_FILE, 'utf8')
  } catch {
    return ''
  }
})()
const loaded = saltsRead(saltsText)
const saltsSeen = new Map<string, number>(loaded.seen) // oldest first, as saltKeep drops them
export const saltsBusy = new Set<string>()
let saltsUnkept = false // the last write failed: said once in daemon.log
let appended = loaded.clean ? 0 : -1 // lines since the last compaction; -1: the file must be rewritten before a line goes on it
const saltsPrune = (now: number) => {
  for (const [k, at] of saltsSeen) if (now - at > 2 * SEALED_AGE) saltsSeen.delete(k)
  else break // oldest first: the rest are newer
}
// the whole file again: the live salts only, a line each. writeAtomic: a failure leaves the file as it was
function saltsCompact(now = Date.now()) {
  saltsPrune(now)
  writeAtomic(SALTS_FILE, [...saltsSeen].map(([k, at]) => `${k} ${at}\n`).join(''), 0o600)
  appended = 0
}
// the tick's: nothing appended and none to drop, nothing written
const compactTry = (always = false) => {
  const oldest = saltsSeen.values().next().value
  if (!always && appended === 0 && (oldest === undefined || Date.now() - oldest <= 2 * SEALED_AGE)) return
  try {
    saltsCompact()
  } catch (e) {
    log(`e2e salts not compacted: ${(e as Error).message}`) // the file as it was; appended -1 still makes the next call rewrite it first
  }
}
if (saltsText) compactTry(true) // no file yet: the first call makes it
ticks.register('saltsCompact', COMPACT_MS, () => compactTry(), { unref: true })
// kept by its bytes' own spelling: the 22nd character's low 4 bits aren't the salt's, so 16 spellings decode to one salt
export function saltOf(s: unknown): { h: string; b: Buffer } | undefined {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(s)) return undefined
  const b = Buffer.from(s, 'base64')
  const h = b.toString('base64')
  if (saltsSeen.has(h) || saltsBusy.has(h)) return undefined
  saltsBusy.add(h)
  return { h, b }
}
// its call opened and is recent: kept, on disk too before the call runs; '' then, else why it's refused (503): full of
// live salts, or the file couldn't be written (fails closed: run without it, a restart would forget the salt and a
// replay of the call would run again)
export function saltKeep(h: string): string {
  const now = Date.now()
  saltsPrune(now)
  if (saltsSeen.size >= SALTS_MAX) return 'too many sealed calls in the last 10 minutes: try again in a few'
  saltsSeen.set(h, now)
  saltsBusy.delete(h)
  try {
    if (appended < 0 || appended >= COMPACT_LINES) saltsCompact(now) // this salt in it
    else appendFileSync(SALTS_FILE, `${h} ${now}\n`, { mode: 0o600 }), appended++
    saltsUnkept = false
  } catch (e) {
    appended = -1 // a line maybe cut short: the next one rewrites the file first
    saltsSeen.delete(h) // not kept: the same call may come again once the file can be written
    if (!saltsUnkept) log(`e2e salts not kept: ${(e as Error).message}: sealed calls refused till a write works`) // once till then
    saltsUnkept = true
    return "this Mac couldn't save the call's replay guard (e2e-salts.json): try again in a moment"
  }
  return ''
}
// a failed sealed call (a salt again, not its key, too old), by the address the tunnel says (ipOf; one that lies dodges
// it: saltKeep is what holds against a flood): FAILS_MAX in a minute and that address is refused till the minute's out.
// ponytail: FAILS_KEPT addresses at most, the oldest forgotten
export const FAILS_MAX = 20
const FAILS_KEPT = 1000
const fails = new Map<string, { n: number; at: number }>()
export const failsOf = (who: string) => (f => (f && Date.now() - f.at < 60e3 ? f : undefined))(fails.get(who))
export function sealedFailed(who: string) {
  const f = failsOf(who) ?? { n: 0, at: Date.now() }
  f.n++
  fails.delete(who)
  fails.set(who, f)
  if (fails.size > FAILS_KEPT) fails.delete(fails.keys().next().value!)
}
export const OLD_PAGE = 'Laki was updated: remote access is end to end now. Open a new link from Laki on your Mac (Settings › Remote access).'

// L15: a refused WebSocket logged once per address and Origin, then how many more once a minute: a page that retries
// for good doesn't fill daemon.log (it rotates past 10 MB as it runs too: logTick)
const refused = new Map<string, number>() // the ones since the last minute's line
let refusedStop: (() => void) | undefined
export function refusedWs(who: string) {
  const n = refused.get(who)
  if (n === undefined) log('refused websocket', who)
  refused.set(who, (n ?? -1) + 1)
  refusedStop ??= ticks.register('refusedWs', 60000, () => {
    for (const [k, more] of refused) more ? (log(`refused websocket ${k}: ${more} more in the last minute`), refused.set(k, 0)) : refused.delete(k)
    if (!refused.size) refusedStop?.(), (refusedStop = undefined)
  }, { unref: true })
}

// D3: a paired device's sockets, by its id: closed the moment it's revoked or expires
export const devSocks = new Map<import('ws').WebSocket, string>()
// D6: what a locked page (a passkey device's, before its unlock) may call and be sent
export const UNLOCK = new Set(['ping', 'passkeyChallenge', 'passkeyUnlock', 'passkeyPin'])
const LOCK_EVS = new Set(['locked', 'passkey', 'awaitingMacApproval'])
// a locked page gets how to unlock and the answers to the calls it made while locked (asked), not one made before
export const lockOk = (c: core.Conn, m: unknown) => typeof m === 'object' && m !== null && !Buffer.isBuffer(m) && (({ ev, id }) => LOCK_EVS.has(ev as string) || (ev === undefined && !!c.asked?.has(id)))(m as { ev?: unknown; id?: unknown })
export const devOf = (c?: core.Conn) => {
  if (!c?.device) throw new Error("a paired device's page only")
  return c.device
}
// M4: a paired device's Web Push ({}: the key to subscribe with; { sub }: its subscription, a browser vendor's push
// service's; { off: true }): pushSub, over its page's own sealed socket, unlocked (D6: a locked page's calls are refused
// before here), never /rpc's; /push's for a page from before
export function pushSub(id: string, p: { sub?: unknown; off?: unknown }) {
  if (p.off === true) return remoteMod.devicePush(id, undefined), { ok: true }
  if (p.sub === undefined) return { key: phoneMod.vapid().pub }
  if (!subOk(p.sub)) throw new Error("not a subscription from a browser's push service")
  remoteMod.devicePush(id, p.sub)
  return { ok: true }
}
export const sockDevice = (c?: core.Conn) => {
  if (!c || !core.clients.has(c) || c.locked) throw new Error("a paired device's page only, unlocked")
  return devOf(c)
}
// locked: its page asks (pin: Use PIN instead is there); unlocked: the state and what waits, as a page that opened
export const lockedSay = (c: core.Conn) => c.send({ ev: 'locked', pin: remoteMod.pinFallback() })
// locked again (its idle minutes): off its terminals too, so none waits on it as their responder (its page attaches
// again as it unlocks: api.ts' open)
export function lock(c: core.Conn) {
  c.locked = true
  c.asked = new Set()
  for (const s of core.sessions.values()) s.detach(c)
  lockedSay(c)
}
export function unlocked(c: core.Conn) {
  if (!c.locked) return true
  c.locked = false
  c.asked = undefined
  c.at = Date.now()
  core.hello(c)
  widgetAsks(c)
  noticesTo(c)
  return true
}
// D6: a passkey device's page with no call for its idle minutes locks (its next call would too): told at once
// and a locked one whose lock is gone for good (passkeys turned off, its passkey gone: lockGone) opens
export function idleLock(now = Date.now()) {
  const idle = remoteMod.idleMs()
  for (const c of core.clients)
    if (c.device && c.locked && remoteMod.lockGone(c.device)) unlocked(c)
    else if (c.device && idle > 0 && !c.locked && remoteMod.deviceLocks(c.device) && now - (c.at ?? now) > idle) lock(c)
}
// just paired: its page offers to set a passkey up
export const offer = (c: core.Conn) => c.device && remoteMod.passkeyOffer(c.device) && c.send({ ev: 'passkey', offer: true })
remoteMod.onGone(ids => {
  for (const [ws, id] of devSocks) if (ids.includes(id)) ws.close(4401, 'revoked')
})
// remote access's sockets (a page token's and the paired devices'): closed as it stops
export const farSocks = new Set<import('ws').WebSocket>()
remoteMod.onStopped(() => {
  for (const ws of farSocks) ws.close(4401, 'remote access stopped')
})

// LAKI_DEV_ORIGIN's origins (a dev renderer's, this Mac's only), for a dev run alone: a daemon from source (main.ts),
// the rig's, or LAKI_DEV=1 (main's npm run dev, which runs the built daemon) outside an installed app's bundle. Else
// none, said once (main.ts): launchctl setenv reaches a daemon an installed app or CLI starts too
export function devOrigins(env: NodeJS.ProcessEnv, script: string, rig: boolean) {
  const asked = env.LAKI_DEV_ORIGIN?.split(',').filter(o => /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o)) ?? []
  const dev = rig || script.endsWith('.ts') || (env.LAKI_DEV === '1' && !/[\\/]resources[\\/]app[\\/]out[\\/]/i.test(script))
  return { origins: dev ? asked : [], ignored: !dev && !!env.LAKI_DEV_ORIGIN }
}
