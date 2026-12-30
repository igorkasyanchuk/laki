// R373: this Mac offline, in one place. Known from a turn that failed on the network, or from no interface with an address
// as a prompt is about to go; then looked at every LOOK_MS till it's back (nothing is polled while online). Offline: a
// prompt waits in its tab's queue (netHolds: send, deliver, a new chat's first one; Send now goes anyway), and a turn that
// failed as nothing was reachable gets "continue" once the network is back, TRIES times in a row at most; a batch's step or
// a waiting bot hears that it goes on (turnEnds' again), never that it failed. Not held: an agent on this Mac's own model
// (a localhost address in its env), one on a host (its own network), opencode and pi (any model). ponytail: in memory: a
// restart while offline forgets which turns waited for it
import { existsSync } from 'node:fs'
import { lookup } from 'node:dns/promises'
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'
import { offlineSaid } from '../shared/netFail.ts'
import type { Tab } from '../shared/types.ts'
import { changed, log, presetOf, queueResume, sayContinue, state } from './core.ts'
import { inRig } from './dir.ts'

const LOOK_MS = Number(process.env.LAKI_OFFLINE_MS) || 10_000 // tests' shorter
const FILE = process.env.LAKI_OFFLINE_FILE // a rig's: offline while it's there (a rig never asks the network)
const SETTLE = 1500 // its last turn's end drawn first
const TRIES = 3
const HOSTS = ['api.anthropic.com', 'github.com', 'one.one.one.one'] // names alone, asked only after something failed
const NEEDS = new Set(['claude', 'codex', 'gemini', 'grok', 'cursor', 'copilot'])
let since: number | undefined
let looking: Promise<boolean> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
const waits = new Map<string, string>() // tab → its failure's line, its turn to go on
const tries = new Map<string, number>() // tab → its turns that failed so in a row, none ending well since

const wired = () => Object.values(networkInterfaces()).flat().some(a => a && !a.internal && !/^(?:fe80|169\.254\.)/i.test(a.address))
const dial = (host: string, port: number) =>
  new Promise<boolean>(ok => {
    const s = connect({ host, port, timeout: 5000 })
    const end = (v: boolean) => (s.destroy(), ok(v))
    s.once('connect', () => end(true)).once('error', () => end(false)).once('timeout', () => end(false))
  })
async function reach(): Promise<boolean> {
  if (inRig()) return !FILE || !existsSync(FILE)
  if (!wired()) return false
  const via = state.settings?.outProxy || process.env.HTTPS_PROXY || process.env.https_proxy || '' // names may resolve on the proxy alone
  const proxy = (at: string) => (u => dial(u.hostname, Number(u.port) || (u.protocol === 'https:' ? 443 : 80)))(new URL(at))
  if (URL.canParse(via)) return proxy(via)
  // or one the agents alone go through (Settings' env, a profile's): it answers, or a name resolves
  const theirs = [state.settings?.env, ...(state.settings?.presets ?? []).map(p => p.env)].flatMap(e => [e?.HTTPS_PROXY, e?.https_proxy]).filter((u): u is string => !!u && URL.canParse(u))
  const late = new Promise<false>(no => setTimeout(() => no(false), 5000).unref())
  return Promise.race([Promise.any([...HOSTS.map(h => lookup(h)), ...theirs.map(u => proxy(u).then(ok => ok || Promise.reject(new Error('no answer'))))]).then(() => true, () => false), late])
}
export function look(): Promise<boolean> {
  return (looking ??= reach().then(ok => (ok ? back() : gone(), ok)).finally(() => (looking = undefined)))
}
function gone() {
  if (since === undefined) (since = Date.now()), log('offline: prompts wait till the network is back'), changed()
  timer ??= setTimeout(() => ((timer = undefined), void look()), LOOK_MS).unref()
}
function back() {
  const was = since
  since = undefined
  if (was !== undefined) log(`online again after ${Math.round((Date.now() - was) / 1000)} s`), changed()
  for (const [id, said] of [...waits]) setTimeout(() => goOn(id, said), SETTLE).unref()
  if (was !== undefined) for (const t of state.tabs) if (t.queue?.length && !t.queueHeld && !waits.has(t.id) && needs(t)) queueResume(t.id)
}
function goOn(id: string, said: string) {
  if (since !== undefined || waits.get(id) !== said) return // gone again: as it's back
  waits.delete(id)
  const t = state.tabs.find(x => x.id === id)
  if (t && !sayContinue(t, said) && t.queue?.length && !t.queueHeld) queueResume(id)
  changed()
}
function needs(t: Tab) {
  if (t.kind !== 'agent' || !NEEDS.has(t.preset ?? '') || state.workspaces.find(w => w.id === t.workspace)?.host) return false
  return !Object.values({ ...state.settings?.env, ...presetOf(t)?.env }).some(v => /\/\/(?:localhost|127\.0\.0\.1|\[::1\])/.test(String(v)))
}
// a prompt that waits: the Mac is offline (or has no address at all: looked at from now on)
export function netHolds(t: Tab) {
  if (!needs(t)) return false
  if (since === undefined && !inRig() && !wired()) void look(), (since ??= Date.now())
  return since !== undefined
}
// core's, a turn that failed: true: nothing was reachable, and it goes on as the network is back
export function netFailed(t: Tab, words: string, said: string) { // said: its line, the one it goes on after
  if (t.flow || !needs(t) || !offlineSaid(words) || (tries.get(t.id) ?? 0) >= TRIES) return false
  tries.set(t.id, (tries.get(t.id) ?? 0) + 1)
  waits.set(t.id, said)
  void look()
  return true
}
export const netOk = (id: string) => void (tries.delete(id), waits.delete(id)) // a turn of its that ended well
export const netWaits = (id?: string) => !!id && waits.has(id) // botBatch.ts: its step isn't late meanwhile
export const netView = (t: Tab) => (since !== undefined && (waits.has(t.id) || (!!t.queue?.length && !t.queueHeld && needs(t))) ? { offline: since } : {})
