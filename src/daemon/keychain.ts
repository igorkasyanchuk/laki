// Laki AI's keys (ai.ts: OpenRouter's, Your endpoint's) in the macOS Keychain where that's safe, else each in its 0600
// file as before. The Keychain only on a Mac, from a Developer ID signed build (codesign -dv on the binary, once: an
// ad-hoc signature is a new one after each update, and the Keychain would ask again every time) and the default data
// folder (~/.laki or ~/.laki-electron, whether or not LAKI_HOME says so: Laki's own launcher and tabs set it; a test's
// or another folder keeps files). A test's daemon forces it with LAKI_KEYCHAIN=1, through the
// `security` its PATH has (the rig's fake). /usr/bin/security: service "Laki AI", the key's name as the account; a
// write goes through `security -i` on stdin (never on a command line: ps shows those), then is read back. Each call
// waits 5 s at most; a value is never logged. A file there is the key to keep (not moved yet, or written when the
// Keychain failed): moved in once it reads back the same, then removed. Read once, then kept in memory (a read the
// Keychain didn't answer: asked again after a minute). A name or value with a line break or a NUL never goes in: on
// security -i's stdin it would end the command there and run the rest as more commands (kcSet false: its file keeps
// it). Widget secrets are kept here too (widgets.ts, one item: their JSON), and webhooks' (inbound.ts, hook:<name>).
// Wrapped (WRAP): with the app's window open, a value goes into the Keychain as "v10:" and Electron's safeStorage of it
// (main's kc-wrap, a Developer ID build only: its key is the app's own Keychain item, which another program reading it
// is asked about), so a plain `security find-generic-password` from an agent's tab gets that and not the secret. The
// app's window does it for the daemon (setWrapper: main.ts' kcWrap over the window's socket, 3 s each, else the plain
// way). A write goes in plain first, then wrapped once the app gives it back (never lost to a crash in between; the
// plain one is there that long), but a secret you save (keyWriteSafe) is wrapped first; a plain one read is wrapped then too. A wrapped one read with no app open: unread
// until the app is (keyUnread; onKeys tells core, which fills what it missed). Headless (no window ever): plain, as
// before, and keysWhere says so
// Locked (keysLocked, the view's secretsLocked: names only): read wrapped, no window to unwrap them yet; a schedule or
// Telegram that needs one then says so (alerts.ts lockedNotice). Headless (setHeadless, Settings › Security › With Laki
// closed: settings.allowHeadless): the names you let a daemon with no window read, kept plain in the Keychain (never
// wrapped; one read wrapped is written back plain as the app unwraps it), as any other program of yours could
// kcWarm (main.ts, before the state loads): the names it will read asked for together, KC_AT_ONCE at a time, async, 5 s
// each, so the start doesn't wait on one sync spawn per name; keyRead takes a warmed answer once (keyWrite drops it).
// ponytail: a name not warmed is still a sync spawn on its first read (a few ms; 5 s at worst)
import { execFile, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import type { KeyLeft } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { dir, inRig } from './dir.ts'

const SERVICE = 'Laki AI'
const forced = () => inRig() && process.env.LAKI_KEYCHAIN === '1'
let on: boolean | undefined
export function keychainOn() {
  if (on !== undefined) return on
  if (forced()) return (on = true)
  if (process.platform !== 'darwin' || inRig() || ![join(homedir(), '.laki'), join(homedir(), '.laki-electron')].includes(resolve(dir))) return (on = false)
  const r = spawnSync('/usr/bin/codesign', ['-dv', process.execPath], { encoding: 'utf8', timeout: 5000 })
  return (on = /^Authority=Developer ID Application:/m.test(r.stderr ?? ''))
}
const bin = () => (forced() ? 'security' : '/usr/bin/security')
const sec = (args: string[], input?: string) => spawnSync(bin(), args, { encoding: 'utf8', timeout: 5000, ...(input !== undefined && { input }) })
const KC_AT_ONCE = 4
const warm = new Map<string, string>() // kcWarm's answers, each taken once by keyRead ('': no such item)
export async function kcWarm(names: string[]) {
  if (!keychainOn()) return
  const todo = [...new Set(names)].filter(n => typeof n === 'string' && !kept.has(n) && !warm.has(n))
  const one = (name: string) =>
    new Promise<void>(done =>
      execFile(bin(), ['find-generic-password', '-s', SERVICE, '-a', name, '-w'], { encoding: 'utf8', timeout: 5000 }, (e, out) => {
        const code = e ? (e as { code?: unknown }).code : 0
        if (code === 0) warm.set(name, out.replace(/\n$/, ''))
        else if (code === 44) warm.set(name, '')
        done() // not answered (a timeout, a locked Keychain): keyRead asks again itself
      }),
    )
  await Promise.all(Array.from({ length: Math.min(KC_AT_ONCE, todo.length) }, async () => {
    for (let n = todo.shift(); n !== undefined; n = todo.shift()) await one(n)
  }))
}
const warmed = (name: string) => (v => (warm.delete(name), v))(warm.get(name))
// undefined: the Keychain didn't answer; '': no such item (44: errSecItemNotFound)
export function kcGet(name: string): string | undefined {
  const r = sec(['find-generic-password', '-s', SERVICE, '-a', name, '-w'])
  return r.status === 0 ? r.stdout.replace(/\n$/, '') : r.status === 44 ? '' : undefined
}
const q = (s: string) => `"${s.replace(/[\\"]/g, c => `\\${c}`)}"`
const ONE_LINE = /^[^\r\n\0]*$/ // security -i reads a command a line
export const kcSet = (name: string, value: string) => ONE_LINE.test(name) && ONE_LINE.test(value) && sec(['-i'], `add-generic-password -U -s ${q(SERVICE)} -a ${q(name)} -w ${q(value)}\n`).status === 0 && kcGet(name) === value
export const kcRm = (name: string) => (s => s === 0 || s === 44)(sec(['delete-generic-password', '-s', SERVICE, '-a', name]).status)

export const WRAP = 'v10:'
type Wrapper = (op: 'wrap' | 'unwrap', value: string) => Promise<string> // rejects: no window, 3 s, refused
let wrapper: Wrapper | undefined
const told: (() => void)[] = []
export const onKeys = (f: () => void) => void told.push(f) // a wrapped value read now: core (envAgain), schedule (a run that waited for it)
const wrappedRaw = new Map<string, string>() // read wrapped, not unwrapped yet: by name
const plain = new Set<string>() // read or written plain: wrapped once there's a wrapper
export function setWrapper(w?: Wrapper) {
  wrapper = w
  if (!w) return
  for (const [name, raw] of wrappedRaw) unwrapNow(name, raw)
  for (const name of plain) wrapNow(name, kept.get(name) ?? '')
}
export const wrapping = () => !!wrapper
function unwrapNow(name: string, raw: string) {
  void wrapper?.('unwrap', raw.slice(WRAP.length)).then(
    v => {
      if (wrappedRaw.get(name) !== raw) return // written meanwhile
      wrappedRaw.delete(name)
      kept.set(name, v)
      retry.delete(name)
      where.set(name, 'Keychain (wrapped)')
      if (headless.has(name)) toPlain(name, v)
      for (const f of told) f()
    },
    () => {}, // the app couldn't: still unread, asked again as it connects
  )
}
function wrapNow(name: string, value: string) {
  if (!value || !keychainOn() || headless.has(name)) return void plain.delete(name)
  if (!wrapper) return // kept in plain: wrapped as the app connects (setWrapper)
  void wrapper('wrap', value).then(
    w => {
      if (kept.get(name) !== value) return // a newer value meanwhile: its own wrap
      if (ONE_LINE.test(w) && kcSet(name, WRAP + w)) plain.delete(name), where.set(name, 'Keychain (wrapped)')
    },
    () => {}, // stays plain, wrapped as the app connects again
  )
}
const kept = new Map<string, string>()
const retry = new Map<string, number>() // a read the Keychain didn't answer: when to ask it again
const where = new Map<string, string>() // name → Keychain, or file (and why, when the Keychain failed)
// R132: as it was typed, but for the newline keyStore ends it with (as kcGet); blanks alone: no value. A key someone may
// have pasted into its file by hand is trimmed where it's used (ai.ts, slack.ts, telegram.ts…)
const fileOf = (path: string) => {
  try {
    return (v => (v.trim() ? v : ''))(readFileSync(path, 'utf8').replace(/\r?\n$/, ''))
  } catch {
    return ''
  }
}
export function keyRead(name: string, path: string): string {
  const k = kept.get(name)
  if (k !== undefined && !((retry.get(name) ?? Infinity) < Date.now())) return k
  retry.delete(name)
  const pre = warm.has(name) ? { got: warmed(name) } : undefined // kcWarm's answer: taken whichever way this goes
  let v = fileOf(path)
  if (!keychainOn()) where.set(name, 'file')
  else if (v) kcSet(name, v) ? (rmSync(path, { force: true }), where.set(name, 'Keychain')) : where.set(name, "file (the Keychain didn't take it)")
  else {
    const got = pre ? pre.got : kcGet(name)
    if (got === undefined) where.set(name, "file (the Keychain didn't answer)"), retry.set(name, Date.now() + RETRY())
    else if (got.startsWith(WRAP)) {
      // wrapped: '' until the app unwraps it (now, if its window is open)
      wrappedRaw.set(name, got)
      retry.set(name, Date.now() + RETRY())
      where.set(name, "Keychain (wrapped; Laki's window isn't open to read it)")
      unwrapNow(name, got)
    } else (v = got), where.set(name, 'Keychain (not wrapped)'), got && (plain.add(name), wrapNow(name, got))
  }
  if (v && where.get(name) === 'Keychain' && keychainOn()) where.set(name, 'Keychain (not wrapped)'), plain.add(name), wrapNow(name, v) // moved in from its file
  kept.set(name, v)
  return v
}
// a read the Keychain didn't answer (keyRead gave the file's, likely ''): a store of several values written now would
// lose the rest (widgets.ts' secrets)
export const keyUnread = (name: string) => retry.has(name)
// R365: why a name has no value now: wrapped with no window to unwrap it, no answer yet, or none on this Mac (a
// restore on another one); read once if it hasn't been
export type KeyState = 'ok' | 'locked' | 'missing' | 'unknown'
export const keyState = (name: string, path: string): KeyState => (keyRead(name, path) ? 'ok' : wrappedRaw.has(name) ? 'locked' : retry.has(name) ? 'unknown' : 'missing')
// R27: a name whose value in memory (kept) isn't stored yet, keyWriteSafe's wrap under way: the stored one before it
// (undefined: read again from its place), back in memory if the store then fails
const unstored = new Map<string, string | undefined>()
// '': none (removed). Throws when neither the Keychain nor the file took it: memory then has what's still stored
export function keyWrite(name: string, path: string, key: string) {
  try {
    keyStore(name, path, key)
  } catch (e) {
    if (unstored.has(name)) (was => (was === undefined ? kept.delete(name) : kept.set(name, was)))(unstored.get(name))
    throw e
  } finally {
    unstored.delete(name)
  }
}
function keyStore(name: string, path: string, key: string) {
  writes.set(name, (writes.get(name) ?? 0) + 1) // a keyWriteSafe waiting on its wrap: this one is newer
  wrappedRaw.delete(name)
  warm.delete(name)
  if (keychainOn() && (key ? kcSet(name, key) : kcRm(name))) {
    rmSync(path, { force: true })
    where.set(name, key ? 'Keychain (not wrapped)' : 'Keychain')
    kept.set(name, key)
    if (key) plain.add(name), wrapNow(name, key)
    else plain.delete(name)
  } else {
    if (key) writeAtomic(path, `${key}\n`, 0o600) // never half written: a crash keeps the one before
    else rmSync(path, { force: true })
    where.set(name, keychainOn() ? "file (the Keychain didn't take it)" : 'file')
  }
  kept.set(name, key)
  retry.delete(name)
}
const writes = new Map<string, number>() // each name's writes so far: a wrap that comes back after a newer write is dropped
// a secret you save (Laki AI's keys, the Telegram bot's token): with the app's window there to wrap it, wrapped first
// and only then into the Keychain, so it never sits there plain (keyWrite's plain-then-wrapped is for writes that
// can't wait: a crash between the two keeps the plain one). No window, a wrap refused or the Keychain not taking it:
// keyWrite's way. Never logged
export async function keyWriteSafe(name: string, path: string, key: string) {
  if (!key || !keychainOn() || !wrapper || headless.has(name)) return keyWrite(name, path, key)
  const n = (writes.get(name) ?? 0) + 1
  writes.set(name, n)
  // read back as this at once, while its wrap is under way (a blob of many, widget-secrets: the next change builds on it)
  if (!unstored.has(name)) unstored.set(name, retry.has(name) ? undefined : kept.get(name)) // has: one still waiting before this, its value never stored
  kept.set(name, key)
  retry.delete(name)
  const w = await wrapper('wrap', key).catch(() => undefined) // 3 s at most (main.ts' wrapVia)
  if (writes.get(name) !== n) return // a newer write meanwhile: its value stands
  if (!w || !ONE_LINE.test(w) || !kcSet(name, WRAP + w)) return keyWrite(name, path, key)
  for (const m of [wrappedRaw, warm, retry, unstored]) m.delete(name)
  plain.delete(name)
  rmSync(path, { force: true })
  kept.set(name, key)
  where.set(name, 'Keychain (wrapped)')
}
// keyWriteSafe for a caller that can't wait (it's read back at once, keyRead): its failure in daemon.log, never the value
export const keySave = (name: string, path: string, key: string) => void keyWriteSafe(name, path, key).catch((e: Error) => console.error(`keychain: ${name} not saved: ${e.message}`))
// the view's secretsLocked: read wrapped, not unwrapped yet (no window that can): names only
export const keysLocked = () => [...wrappedRaw.keys()].sort()
// the view's secretsHeld (Settings › Security › With Laki closed): every name in the Keychain so far, names only
export const keysHeld = () => (keychainOn() ? [...where].filter(([, w]) => w.startsWith('Keychain')).map(([k]) => k).sort() : [])
const headless = new Set<string>()
const HEADLESS = 'Keychain (not wrapped: you let it be read with Laki closed)'
const toPlain = (name: string, v: string) => keychainOn() && kcSet(name, v) && (plain.delete(name), where.set(name, HEADLESS))
// settings.allowHeadless (core's load, and its settingsSet, once the patch is checked): each name added written back plain now
// (one still locked: as the app unwraps it), each taken out wrapped again (now, or as the app connects). The list kept
export function setHeadless(names: unknown): string[] | undefined {
  const now = new Set(Array.isArray(names) ? names.filter((n): n is string => typeof n === 'string' && n.length <= 200).slice(0, 200) : [])
  for (const n of now) if (!headless.has(n) && (headless.add(n), kept.get(n)) && !plain.has(n)) toPlain(n, kept.get(n)!)
  for (const n of now) plain.delete(n)
  for (const n of [...headless]) if (!now.has(n)) headless.delete(n), kept.get(n) && (plain.add(n), wrapNow(n, kept.get(n)!))
  return now.size ? [...now] : undefined
}
// the diagnostics' line: where each key read or written so far is kept
export const keysWhere = () => (keychainOn() ? `the Keychain${wrapper ? ' (wrapped by the app)' : " (not wrapped: no Laki window that can, a Developer ID build's)"}${where.size ? `: ${[...where].map(([k, w]) => `${k} in ${w}`).join(', ')}` : ''}` : 'files (0600)')
const RETRY = () => Number(process.env.LAKI_KEYCHAIN_RETRY_MS) || 60_000

// a key's files, each module's (keyFiles, at its import: [its name, its file]); keySweep (main.ts as the state loads,
// and Settings › Security's Try again): each file still there moved into the Keychain as keyRead moves one (the file
// gone only once the Keychain reads the value back), so no key waits in plain text for its first read. One that
// stays: named in the view and laki doctor (keysLeft: its name, its file, why; never its value). An empty one: no key
const listers: (() => [string, string][])[] = []
export const keyFiles = (f: () => [string, string][]) => void listers.push(f)
let left: KeyLeft[] = []
export const keysLeft = () => left
export function keySweep(): KeyLeft[] {
  left = []
  if (!keychainOn()) return left
  let refused = false // once it refuses one (or doesn't answer: 5 s a call), the rest aren't asked: the start doesn't wait on each
  for (const [name, path] of listers.flatMap(f => { try { return f() } catch { return [] } })) {
    const v = fileOf(path)
    if (!v) continue
    const one = ONE_LINE.test(v)
    const asked = one && !refused
    if (asked) {
      kept.delete(name) // read from its file again: the one to keep
      keyRead(name, path)
    }
    if (existsSync(path)) (refused ||= one), left.push({ name, file: relative(dir, path), why: asked ? "the Keychain didn't take it" : one ? 'not asked: the Keychain refused one before it' : 'it has more than one line' })
  }
  return left
}
