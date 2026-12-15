// X10 (a spike): Servers: another Laki's workspaces and asks in this one's sidebar and Needs you, read only, through its
// remote access (its link and PIN, as a phone pairs). Laki's window can't open it itself: remote access wants its own
// page's Origin, and the app's is app://laki; so the daemon dials it (Origin: the server's), seals every frame as its
// page does (e2e.ts, PAGE) and keeps a small snapshot per server (no token, no secret) in the view's `servers`. Its token
// and secret in the Keychain (server-<id>). Nothing goes back: no answer, no message, no terminal (docs/dev/remote.md:
// what two-way would need)
import { randomBytes, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import WebSocket from 'ws'
import { ASK_SAID, type ServerSnap, type ServerView, type TabView, type View, wsShown } from '../shared/types.ts'
import { changed, log, save, state } from './core.ts'
import { dir } from './dir.ts'
import { channel, keyOf, PAGE } from './e2e.ts'
import { keyFiles, keyRead, keyWrite } from './keychain.ts'
import { redact } from './share.ts'

export const SERVER_API = 300 // the oldest view this reads (its tabs' status and ask); older: "Update Laki on <server>"
const RETRY_MS = Number(process.env.LAKI_SERVERS_RETRY_MS) || 30_000
const keyName = (id: string) => `server-${id}`
const keyFile = (id: string) => join(dir, keyName(id))
keyFiles(() => (state.servers ?? []).map(s => [keyName(s.id), keyFile(s.id)]))
const secretOf = (id: string) => {
  try {
    const j = JSON.parse(keyRead(keyName(id), keyFile(id)) || 'null') as { token?: string; key?: string } | null
    return j?.token && j.key ? { token: j.token, key: Buffer.from(j.key, 'base64url') } : undefined
  } catch {
    return undefined
  }
}
// where it's dialed: its own origin; tests' LAKI_SERVERS_DIAL maps a tunnel's to this Mac (127.0.0.1 only)
function dialOf(url: string) {
  try {
    const to = (JSON.parse(process.env.LAKI_SERVERS_DIAL ?? '{}') as Record<string, unknown>)[url]
    if (typeof to === 'string' && /^http:\/\/127\.0\.0\.1:\d+$/.test(to)) return to
  } catch {}
  return url
}

// ---------- add (the link's one-time key for its own token, as a page's /pin), remove
export async function serverAdd(p: { link?: unknown; pin?: unknown; name?: unknown }) {
  let u: URL
  try {
    u = new URL(String(p.link ?? '').trim())
  } catch {
    throw new Error('its remote access link (Settings › Remote access on that Laki: Copy link)')
  }
  const h = new URLSearchParams(u.hash.slice(1))
  const t = h.get('t') ?? ''
  const k = h.get('k') ?? ''
  if (u.protocol !== 'https:' || !/^[0-9a-f]{64}$/.test(t) || !/^[\w-]{43}$/.test(k)) throw new Error("that isn't a remote access link: https://…/#t=…&k=…")
  if ((state.servers ?? []).some(s => s.url === u.origin)) throw new Error(`${u.host} is here already`)
  const pin = typeof p.pin === 'string' && p.pin.trim() ? p.pin.trim() : undefined
  const r = await fetch(`${dialOf(u.origin)}/pin`, { method: 'POST', headers: { origin: u.origin }, body: JSON.stringify({ token: t, ...(pin && { pin }) }), signal: AbortSignal.timeout(15_000), redirect: 'error' })
    .then(x => x.json() as Promise<{ need?: boolean; token?: string; left?: number; error?: string }>)
    .catch((e: Error) => {
      throw new Error(`${u.host} didn't answer (${e.message})`)
    })
  if (r.need && !r.token) throw new Error(pin ? `a wrong PIN${r.left !== undefined ? `: ${r.left} tries left` : ''}` : 'its PIN, as that Laki shows it')
  if (!r.token) throw new Error(r.error ?? 'that link was used already: copy a new one on that Laki')
  const id = randomUUID().slice(0, 8)
  keyWrite(keyName(id), keyFile(id), JSON.stringify({ token: r.token, key: k }))
  ;(state.servers ??= []).push({ id, name: String(p.name ?? '').trim().slice(0, 60) || u.host, url: u.origin })
  save()
  dial(id)
  changed()
  return serversView()?.find(s => s.id === id)
}
export function serverRm(p: { id?: unknown }) {
  const s = state.servers?.find(x => x.id === p.id)
  if (!s) throw new Error(`no server ${String(p.id)}`)
  state.servers = state.servers!.filter(x => x !== s)
  if (!state.servers.length) delete state.servers
  hang(s.id)
  keyWrite(keyName(s.id), keyFile(s.id), '')
  save()
  changed()
  return true
}

// ---------- each one's socket: sealed as its page's; its views read into a snapshot; a drop: emptied, tried again
const snaps = new Map<string, ServerSnap>()
const socks = new Map<string, WebSocket>()
const timers = new Map<string, NodeJS.Timeout>()
let stopped = false
const set = (id: string, s: ServerSnap) => (snaps.set(id, s), changed())
function hang(id: string) {
  clearTimeout(timers.get(id))
  timers.delete(id)
  socks.get(id)?.terminate()
  socks.delete(id)
  snaps.delete(id)
}
function dial(id: string) {
  const s = state.servers?.find(x => x.id === id)
  if (!s || stopped || socks.has(id)) return
  const sec = secretOf(id)
  if (!sec) return set(id, { state: 'down', why: 'its key is gone: remove it and add it again' })
  if (!snaps.get(id)?.workspaces?.length) set(id, { state: 'connecting' })
  const ws = new WebSocket(`${dialOf(s.url).replace(/^http/, 'ws')}/ws`, { origin: s.url, handshakeTimeout: 15_000 })
  socks.set(id, ws)
  let ch: ReturnType<typeof channel> | undefined
  ws.on('message', (raw, binary) => {
    try {
      if (!ch) {
        const j = JSON.parse(String(raw)) as { e2e?: number; salt?: string }
        if (binary || j.e2e !== 1 || typeof j.salt !== 'string') return ws.close() // never in clear
        const mine = randomBytes(16)
        ch = channel(keyOf(sec.key, Buffer.concat([Buffer.from(j.salt, 'base64'), mine])), PAGE)
        return ws.send(Buffer.concat([mine, ch.seal(JSON.stringify({ auth: sec.token }))]))
      }
      if (!binary) return // a clear frame after the salt: ignored, as its page does
      const m = JSON.parse(String(ch.open(raw as Buffer))) as { ev?: string; view?: View }
      if (m.ev === 'state' && m.view) set(id, snapOf(s.name, m.view))
    } catch (e) {
      log(`server ${s.name}: ${(e as Error).message}`)
      ws.close()
    }
  })
  ws.on('error', e => log(`server ${s.name}: ${e.message}`))
  ws.on('close', (code, why) => {
    if (socks.get(id) !== ws) return
    socks.delete(id)
    if (!state.servers?.some(x => x.id === id)) return
    set(id, { state: 'down', why: String(why) || (code === 1006 ? 'out of reach' : `closed (${code})`) }) // emptied: nothing stale shows
    if (!stopped) timers.set(id, setTimeout(() => (timers.delete(id), dial(id)), RETRY_MS).unref())
  })
}
// a view's few parts it shows: projects, workspaces (not archived) with their agents' state, the asks (S28: secrets'
// shapes masked; your own window's alone, masked() drops their text for anyone else)
const statusOf = (tabs: TabView[]) => (tabs.some(t => t.status === 'waiting') ? 'waiting' : tabs.some(t => t.status === 'running') ? 'running' : 'idle')
export function snapOf(name: string, v: View): ServerSnap {
  if (!(Number(v.api) >= SERVER_API)) return { state: 'update', why: `Update Laki on ${name}: its view is too old to read` }
  const tabs = v.tabs ?? []
  const live = (v.workspaces ?? []).filter(w => !w.archived)
  return {
    state: 'up',
    projects: (v.projects ?? []).map(p => ({ id: p.id, name: p.name })),
    workspaces: live.map(w => ({ id: w.id, name: wsShown(w), project: w.project, status: statusOf(tabs.filter(t => t.workspace === w.id)) })),
    asks: tabs.filter(t => t.status === 'waiting' && live.some(w => w.id === t.workspace)).map(t => ({ ws: t.workspace, tab: t.id, agent: t.name, question: redact(String(t.ask?.question ?? ASK_SAID)).slice(0, 200) })),
  }
}
export const serversView = (): ServerView[] | undefined => state.servers?.map(s => ({ ...s, ...(snaps.get(s.id) ?? { state: 'connecting' as const }) }))
// main.ts, as the daemon starts and stops
export const serversStart = () => state.servers?.forEach(s => dial(s.id))
export const serversStop = () => ((stopped = true), [...socks.keys()].forEach(hang))
