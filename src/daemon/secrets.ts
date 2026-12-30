// An agent asks you for a secret (laki secret "Stripe key", MCP's laki_secret): a card at the foot of its tab, and its
// tab in Needs you, with a masked field. What you type goes to a 0600 file in <data>/ws-secrets/<ws> (S25: Laki's own
// folder, which a sandboxed agent of that workspace reads and never writes) and the agent gets its path only, so the
// value never goes into the chat or the model's context. Files older than SECRET_HOURS go (secretsTidy, hourly). main.ts imports it; core keeps the
// ask on the tab's runtime (secret) for the view, and what it asks (never a value) in secret-asks.json, so its card is there
// after a daemon restart too (R193, secretsBack): the agent's command is gone by then, so its answer is a message. An agent stopped while it waits leaves the card up to SECRET_WAIT; this Mac's workspaces only (a host has no file of Laki's)

import { randomBytes, randomUUID } from 'node:crypto'
import { closeSync, constants, lstatSync, mkdirSync, lutimesSync, openSync, readdirSync, renameSync, rmSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { SECRET_WAIT } from '../shared/types.ts'
import { broadcast, changed, log, queued, rtOf, save, send, sessions, slug, state, storageRoot, tracked } from './core.ts'
import { dir as dataDir } from './dir.ts'
import { keyFiles, keyRead, keyWrite, keyWriteSafe } from './keychain.ts'
import { isOpRef, opRead } from './onePassword.ts'
import { phone } from './phone.ts'

const SECRET_HOURS = 24
const SECRET_MAX = 64 << 10
export const SECRETS_DIR = '.laki-secrets' // where they were before 0.98: the storage folder's, the agent's own to write
// S25: a workspace's secret files: out of its agents' writes, so no folder on the path can be swapped for a link as one
// is written or tidied. wrapBox.ts lets its wrapped tabs read it (made before they start). _new: one given with no
// workspace yet (a new one's prompt)
const secretsRoot = () => join(dataDir, 'ws-secrets')
export function secretsDirOf(ws: string) {
  if (!/^\w[\w.-]*$/.test(ws)) throw new Error(`${JSON.stringify(ws)}: not a workspace's id`)
  return join(secretsRoot(), ws)
}
export const secretsDropWs = (ws: string) => rmSync(secretsDirOf(ws), { recursive: true, force: true }) // a workspace gone (core's dropWs)
type Field = { name: string; plain?: boolean }
type Open = { tab: string; ws: string; label: string; project?: string; fields?: Field[]; at: number }
const asks = new Map<string, Open & { restarted?: true; done: (r: { path?: string; paths?: Record<string, string>; refused?: string }) => void }>()
const asksFile = () => join(dataDir, 'secret-asks.json')
function asksKeep() {
  const l = [...asks].map(([id, { done: _, restarted: __, ...a }]) => ({ id, ...a }))
  try {
    if (l.length) writeAtomic(asksFile(), JSON.stringify(l), 0o600)
    else rmSync(asksFile(), { force: true })
  } catch (e) {
    log(`secret: open asks not kept: ${(e as Error).message}`) // a restart now drops them, as before
  }
}
// #7: one card for a whole sign-in: each field by its name (email, password), a plain one shown as typed, the rest masked;
// "email:plain" or { name, plain }. 2 to 8, names a slug each, none twice
export function fieldsOf(raw: unknown): Field[] | undefined {
  if (raw === undefined || (Array.isArray(raw) && !raw.length)) return undefined
  if (!Array.isArray(raw)) throw new Error('fields: a list, e.g. --field email:plain --field password')
  const fs = raw.map(f => (typeof f === 'string' ? (m => ({ name: m[1], plain: m[2] === 'plain' }))(/^(.*?)(?::(plain|masked))?$/.exec(f.trim())!) : { name: String((f as Field)?.name ?? ''), plain: (f as Field)?.plain === true }))
  for (const f of fs) if (!/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(f.name)) throw new Error(`${JSON.stringify(f.name)}: a field's name is a word (letters, digits, _ or -), e.g. email or password`)
  if (fs.length < 2 || fs.length > 8) throw new Error('2 to 8 fields (one: laki secret "<what it is>" alone)')
  if (new Set(fs.map(f => f.name.toLowerCase())).size < fs.length) throw new Error('a field named twice')
  return fs.map(f => ({ name: f.name, ...(f.plain && { plain: true }) }))
}
const GIVEN_MAX = 20 // a kept one's gives remembered (SecretKept's given), the newest

// a secret kept for next time (the card's Keep: this project, all projects): its value by keychain.ts (the Keychain, as
// Laki AI's keys, else a 0600 file in <data>/secrets), its name in state.secretsKept (Settings lists the names, Remove
// forgets one). An ask of the same name (by its slug) in that project, else any, shows it saved: one click gives it,
// never on its own. An agent can't list, read or forget them (gates.ts)
const norm = (label: string) => slug(label) || 'secret'
const scopeOf = (scope: string) => (scope === '*' ? '_all' : scope) // _: no project's id (a slug) has it
// the file's name joins them with a dot, which no slug has: shop + api-key and shop-api + key are two files
const keyOf = (k: { scope: string; label: string }) => ({ name: `secret:${scopeOf(k.scope)}:${norm(k.label)}`, file: join(dataDir, 'secrets', `${scopeOf(k.scope)}.${norm(k.label)}`) })
keyFiles(() => (state.secretsKept ?? []).map(k => (x => [x.name, x.file] as [string, string])(keyOf(k)))) // keychain.ts keySweep's
export const keptNames = (st?: { secretsKept?: { scope: string; label: string }[] }) => (Array.isArray(st?.secretsKept) ? st.secretsKept : []).filter(k => typeof k?.scope === 'string' && typeof k.label === 'string').map(k => keyOf(k).name) // R2: main.ts' kcWarm (state.json as read: never a throw at start)
export const keptFor = (project: string | undefined, label: string) =>
  (l => (project && l.find(k => k.scope === project && norm(k.label) === norm(label))) || l.find(k => k.scope === '*' && norm(k.label) === norm(label)))(state.secretsKept ?? [])
// its name goes into the state only once its value is stored (R27): a stop or a full disk meanwhile never leaves a name with no value
async function keep(scope: string, label: string, value: string) {
  mkdirSync(join(dataDir, 'secrets'), { recursive: true, mode: 0o700 })
  const k = keyOf({ scope, label })
  await keyWriteSafe(k.name, k.file, value) // wrapped first with the window there: never in the Keychain plain
  if (scope !== '*' && !state.projects.some(p => p.id === scope)) return keyWrite(k.name, k.file, '') // its project was removed meanwhile (secretsDrop)
  if (keyRead(k.name, k.file) !== value) return // forgotten, or given again, meanwhile: that one stands
  state.secretsKept = [...(state.secretsKept ?? []).filter(x => !(x.scope === scope && norm(x.label) === norm(label))), { scope, label, at: Date.now() }]
  resaved()
  save()
  changed()
}
// an ask's card: whether one is kept for it, when and to which workspace it was last given, and whether this workspace
// never got it (first: a new place asking for it is worth a look)
const cardOf = (id: string, label: string, ws: string, project?: string) => {
  const k = keptFor(project, label)
  const last = k?.given?.[0]
  return { id, label, ...(k && { saved: k.scope === '*' ? ('all' as const) : ('project' as const), first: !(k.given ?? []).some(g => g.ws === ws), ...(last && { last: { at: last.at, name: last.name } }) }) }
}
// the open asks' cards say again whether one is kept for them (one kept, given or forgotten since they asked)
function resaved() {
  for (const a of asks.values()) {
    const r = rtOf(a.tab)
    if (r.secret && !a.fields) r.secret = { ...cardOf(r.secret.id, r.secret.label, a.ws, a.project), ...(a.restarted && { restarted: true as const }) } // a sign-in card's (#7): none kept, its fields stay
  }
}
const forget = (had: { scope: string; label: string }) => {
  const k = keyOf(had)
  keyWrite(k.name, k.file, '')
  state.secretsKept = (state.secretsKept ?? []).filter(x => x !== had)
}
// Remove (Settings): forgotten, its value too
export function secretForget(o: { scope?: unknown; label?: unknown }) {
  const scope = String(o.scope ?? '')
  const label = String(o.label ?? '')
  const had = (state.secretsKept ?? []).find(x => x.scope === scope && norm(x.label) === norm(label))
  if (!had) throw new Error(`no ${label || 'such'} secret kept`)
  forget(had)
  resaved()
  save()
  changed()
  return { forgot: true }
}
// a project removed (core's projectRm): its kept secrets go too, values and all; a project added later under the same
// name (the same id) starts with none
export function secretsDrop(project: string) {
  for (const k of (state.secretsKept ?? []).filter(x => x.scope === project)) forget(k)
}

export function secretAsk(o: { label?: unknown; fields?: unknown; from?: { tab?: string } }) {
  const tab = state.tabs.find(t => t.id === o.from?.tab)
  if (!tab) throw new Error('laki secret runs in a Laki tab: the card that asks you shows there')
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!ws || ws.archived || ws.host) throw new Error(`${ws?.name ?? tab.workspace} ${ws?.host ? "is on an SSH host, where a file on this computer isn't" : 'is archived'}: ask the user to put it in a file`)
  const label = String(o.label ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  if (!label) throw new Error('what is it? laki secret "Stripe key"')
  const fields = fieldsOf(o.fields)
  const r = rtOf(tab.id)
  const old = r.secret && asks.get(r.secret.id)
  if (old?.restarted && norm(old.label) === norm(label)) old.done({}) // R193: asked again since the restart: this card instead
  if (r.secret) throw new Error(`${tab.name} asks for ${r.secret.label} already`)
  const id = randomUUID()
  const was = r.status
  r.secret = fields ? { id, label, fields } : cardOf(id, label, tab.workspace, ws.project) // several fields: none kept
  if (tracked(tab) && was === 'running') r.status = 'waiting' // Needs you, the Dock's count, a notification
  broadcast({ ev: 'turn', tab: tab.id, ws: tab.workspace, kind: 'waiting', text: `${tab.name} asks for a secret: ${label}` })
  phone(tab, 'waiting', `asks for a secret: ${label}`)
  changed()
  return new Promise<{ path: string } | { paths: Record<string, string> }>((ok, no) => {
    const timer = setTimeout(() => finish({ refused: `no answer in ${SECRET_WAIT / 60_000} minutes` }), SECRET_WAIT)
    const finish = (res: { path?: string; paths?: Record<string, string>; refused?: string }) => {
      clearTimeout(timer)
      asks.delete(id), asksKeep()
      if (r.secret?.id === id) r.secret = undefined
      if (r.status === 'waiting' && was === 'running') r.status = 'running' // its command goes on
      changed()
      if (res.paths) ok({ paths: res.paths })
      else if (res.path) ok({ path: res.path })
      else no(new Error(`the user didn't give ${label}: ${res.refused}`))
    }
    asks.set(id, { tab: tab.id, ws: tab.workspace, label, project: ws.project, at: Date.now(), ...(fields && { fields }), done: finish }), asksKeep()
  })
}
// R193: the asks open as the last daemon went, once its tabs are back: each one's card again while its time lasts and its
// agent runs (a shell's: nobody there to tell). No command waits any more: your answer goes to the agent as one message of
// Laki's, before the card goes: an agent that ended can't be told, so the card stays till it runs again
export function secretsBack(now = Date.now()) {
  for (const { id, tab: tabId, ws, label, project, fields, at } of readJson<(Open & { id: string })[]>(asksFile()) ?? []) {
    const tab = state.tabs.find(t => t.id === tabId)
    const left = at + SECRET_WAIT - now
    if (!tab || !tracked(tab) || !(left > 0) || !(sessions.has(tabId) || queued.has(tabId)) || rtOf(tabId).secret) continue
    const r = rtOf(tabId)
    r.secret = { ...(fields ? { id, label, fields } : cardOf(id, label, ws, project)), restarted: true }
    const done = (res: { path?: string; paths?: Record<string, string>; refused?: string }) => {
      const what = res.paths ? `in ${Object.entries(res.paths).map(([k, p]) => `${k}: ${p}`).join(', ')}` : res.path ? `in ${res.path}` : ''
      const said = what ? `The user gave “${label}”, which you asked for before Laki restarted: it is ${what} (read it from there, never print it).` : res.refused === 'refused' ? `The user didn't give “${label}”, which you asked for before Laki restarted.` : ''
      try {
        if (said) send({ target: tabId, text: `[Laki] ${said}`, whenIdle: true })
      } catch (e) {
        if (what) throw e
      }
      clearTimeout(timer)
      asks.delete(id), asksKeep()
      if (r.secret?.id === id) r.secret = undefined
      changed()
    }
    const timer = setTimeout(() => done({}), left) // its time over: the card goes, nobody waits
    asks.set(id, { tab: tabId, ws, label, project, ...(fields && { fields }), at, restarted: true, done })
  }
  asksKeep()
}

// a value as you typed or pasted it (R107): one trailing newline off (a copy's), nothing else, a space at its end kept
function asTyped(v: unknown, none: string) {
  const s = typeof v === 'string' ? v.replace(/\r?\n$/, '') : ''
  if (!s.trim()) throw new Error(none)
  if (s.length > SECRET_MAX) throw new Error(`longer than ${SECRET_MAX >> 10} KB`)
  return s
}

// what was given, told. An agent that can't be (R193: it ended since the restart): its card stays, so the files written for
// this try go: never a copy of the value a try
function tell(a: { done: (r: { path?: string; paths?: Record<string, string> }) => void }, res: { path?: string; paths?: Record<string, string> }) {
  try {
    a.done(res)
  } catch (e) {
    for (const p of [res.path, ...Object.values(res.paths ?? {})]) if (p) rmSync(p, { force: true })
    throw e
  }
}
// your answer (the card's): the value into its file, or no. saved: the one kept for it (its card said so); keep: this
// value kept for next time, for the ask's project or for all projects
export async function secretGive(o: { id?: string; value?: unknown; values?: unknown; refuse?: boolean; saved?: unknown; keep?: unknown }) {
  const a = asks.get(String(o.id))
  if (!a) throw new Error('that ask is gone: the agent stopped waiting')
  if (o.refuse) return a.done({ refused: 'refused' }), { ok: true }
  if (a.fields) {
    // #7: every field's value, each in its own file
    const vs = o.values && typeof o.values === 'object' ? (o.values as Record<string, unknown>) : {}
    const got = a.fields.map(f => ({ f, v: asTyped(vs[f.name], `${f.name} is empty: type it, or Refuse`) }))
    const paths = Object.fromEntries(got.map(g => [g.f.name, writeSecret(a.ws, `${a.label} ${g.f.name}`, g.v)]))
    tell(a, { paths })
    log(`secret: ${a.label} (${a.fields.map(f => f.name).join(', ')}) for ${a.tab} in ${secretsDirOf(a.ws)}`) // the paths, never the values
    return { ok: true }
  }
  const k = o.saved === true ? keptFor(a.project, a.label) : undefined
  if (o.saved === true && !k) throw new Error('none is kept for it any more: type it')
  const value = k ? keyRead(keyOf(k).name, keyOf(k).file) : asTyped(o.value, 'empty: type it, or Refuse')
  if (!value) throw new Error("the kept one can't be read (the Keychain didn't answer?): type it")
  if (!k && (o.keep === 'project' || o.keep === 'all')) {
    if (o.keep === 'project' && !a.project) throw new Error('its workspace has no project: keep it for all projects')
    await keep(o.keep === 'all' ? '*' : a.project!, a.label, value)
    if (asks.get(String(o.id)) !== a) throw new Error('that ask is gone: the agent stopped waiting') // refused, answered or timed out meanwhile
  }
  const path = writeSecret(a.ws, a.label, value)
  tell(a, { path })
  log(`secret: ${a.label} for ${a.tab} in ${path}`) // the path, never the value
  // who got a kept one (this give, or the first of one kept just now): its workspace's id and name as it is now
  const kk = k ?? (o.keep === 'project' || o.keep === 'all' ? keptFor(a.project, a.label) : undefined)
  if (kk) {
    const w = state.workspaces.find(x => x.id === a.ws)
    kk.given = [{ at: Date.now(), ws: a.ws, name: w?.name || a.ws }, ...(kk.given ?? [])].slice(0, GIVEN_MAX)
    kk.count = (kk.count ?? 0) + 1
    resaved()
    save()
    changed()
  }
  return { ok: true }
}
function writeSecret(ws: string, label: string, value: string) {
  const dir = secretsDirOf(ws)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, `${slug(label) || 'secret'}-${randomBytes(3).toString('hex')}`)
  const fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
  try {
    writeSync(fd, value)
  } finally {
    closeSync(fd)
  }
  return path
}
// a secret you pasted into a prompt box (its Pass as a secret, secretHint.tsx): into a 0600 file beside the workspace's
// others (no workspace yet, a new one's prompt: _new), its path back for the prompt; the value is never logged, in the
// view or sent back. The user's, a phone's (gates.ts); never an agent's
export async function secretKeep(o: { value?: unknown; label?: unknown; ws?: unknown; window?: boolean /* main.ts call's: Laki's window */ }) {
  const typed = asTyped(o.value, 'empty: nothing to keep')
  const label = String(o.label ?? 'secret').replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 80) || 'secret'
  const ws = o.ws ? state.workspaces.find(w => w.id === o.ws) : undefined
  if (o.ws && !ws) throw new Error(`no workspace ${String(o.ws)}`)
  if (ws?.archived || ws?.host) throw new Error(`${ws.name ?? ws.id} is ${ws.archived ? 'archived' : 'on an SSH host'}: leave it in the prompt or put it in a file yourself`)
  const ref = isOpRef(typed)
  if (ref && !o.window) throw new Error("a 1Password reference is read on the Mac (Touch ID): attach it in Laki's window there")
  const path = writeSecret(ws?.id ?? '_new', label, ref ? await opRead(typed) : typed)
  log(`secret: ${label} kept from ${ref ? `1Password (${typed.trim()})` : 'a prompt'} in ${path}`) // the path, never the value
  return { path }
}

// S80: what's written and not sent yet (a message for later, a tab's queue and draft, a start put off, a scheduled task's
// prompt): is a secret's file named in it, its whole path (never as the start of another's)
function unsentNames() {
  const texts = [
    ...(state.laters ?? []).map(l => l.text),
    ...state.tabs.flatMap(t => [...(t.queue ?? []), t.draft]),
    ...Object.values(state.stash ?? {}).flatMap(l => l.flatMap(x => [x.text, ...(x.images ?? []).map(i => i.path)])), // C59
    ...state.workspaces.map(w => w.pending?.prompt),
    ...(state.schedules ?? []).map(s => s.prompt),
  ].filter(t => !!t)
  const all = texts.join('\n')
  return (path: string) => {
    for (let i = all.indexOf(path); i >= 0; i = all.indexOf(path, i + 1)) if (!/[\w./-]/.test(all[i - 1] ?? '') && !/^(?:[\w-]|\.\w)/.test(all.slice(i + path.length, i + path.length + 2))) return true
    return false
  }
}

// hourly: each workspace's secrets past SECRET_HOURS (tests pass now), but one a message not sent yet names. Plain files
// only, never what a link names
export function secretsTidy(now = Date.now()) {
  const old = (at: string) => now - lstatSync(at).mtimeMs > SECRET_HOURS * 3600e3
  const tried = (f: () => void) => {
    try {
      f()
    } catch {}
  }
  // a storage folder's .laki-secrets from before 0.98, a day after its last: moved out of the agent's reach first (a
  // rename moves a link itself, never what it names), then tidied as the rest. ponytail: storageDir on another disk
  // (no rename there) leaves it to the storage tidy
  for (const top of [...state.workspaces.map(w => w.storage), storageRoot()])
    tried(() => {
      const was = join(top!, SECRETS_DIR)
      if (!top || !old(was)) return
      mkdirSync(secretsRoot(), { recursive: true, mode: 0o700 })
      renameSync(was, join(secretsRoot(), `.old-${randomBytes(4).toString('hex')}`))
    })
  let n = 0
  const named = unsentNames()
  let dirs: string[] = []
  tried(() => (dirs = readdirSync(secretsRoot())))
  for (const d of dirs) {
    const dir = join(secretsRoot(), d)
    tried(() => {
      if (!lstatSync(dir).isDirectory()) return d.startsWith('.old-') && rmSync(dir) // a link an agent left there: the link alone
      for (const f of readdirSync(dir))
        tried(() => {
          const at = join(dir, f)
          if (!lstatSync(at).isFile()) return
          if (!d.startsWith('.old-') && named(at)) return lutimesSync(at, now / 1000, now / 1000) // S80: a day from when it's sent, or named no more
          if (old(at)) rmSync(at), n++
        })
      if (d.startsWith('.old-')) rmSync(dir, { recursive: true, force: true }) // a day old as it was moved: a folder in it too
    })
  }
  return n
}
