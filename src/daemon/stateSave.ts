// state.json written, out of core.ts (test/docs.test.ts CORE_MAX); core re-exports save, saveNow, saveFlush and
// diskFullNow, as other modules import them from there. In core's cycle: nothing here reads another module's binding as
// it loads (test/load-order.test.ts).
//
// save() marks the state changed and writes it once, SAVE_MS later (one timer, unref'd): a burst of changes (a hook's, a
// scan's, about 225 callers) is one write. E81: the timer's and saveFlush's (main.ts' call() waits for it after each RPC
// but the busy ones that only touch the view's state: an answer means it's on disk) go through writeLater: stringified on
// the thread, then opened, written and synced off it, one at a time, one more waiting at most (it takes the state as it
// starts). saveNow() is all on the thread: saveStop's (shutdown, before a restore's staged state.json moves in: none
// after), a crash's (uncaughtException) and Retry save's. Each write has a number (gen): one that isn't the newest by its
// rename steps back, its temp file gone, so a slow one never lands over a later one. The same text as the last write: none.
// Over SLOW_MS on the thread, counted and logged once a minute at most with the worst (laki doctor: saveSaid). ponytail: a kill -9 or a power cut within
// SAVE_MS of a change loses that change (the RPCs that changed it already wrote)
// A write that fails never throws: saveNow says false, the view says why (diskFull, else saveErr), main.ts' diskTick tries
// again every 30 s and the window's Retry save (saveRetry) at once. A last write that fails at shutdown: said on stderr,
// and the state dumped beside state.json (else in the temp folder). The next start finds the one beside it (rescueLook,
// core's load): state.unsaved, the view's unsavedRescue, until you put it back or discard it (dataBackup.ts stateRescue)
// ponytail: one in the temp folder is put back by hand, as the log says: its name can't tell whose data folder it was
import { randomBytes } from 'node:crypto'
import { chmodSync, closeSync, copyFileSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { open } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { syncDir, writeAtomic } from '../shared/conn.ts'
import type { State, Unsaved } from '../shared/types.ts'
import { STATE_V } from '../shared/update.ts'
import { changed, freeBytes, log, state, statePath } from './core.ts'
import { dir, inRig } from './dir.ts'
import { envJson, envScrub, envStash } from './envKeys.ts'

export const SAVE_MS = 80
const SLOW_MS = 20
let pending: ReturnType<typeof setTimeout> | undefined
let stopped = false
let savedAt = 0
export const lastSaved = () => savedAt // core's used(): a tab's use on disk at most USED_SAVE behind
let writes = 0
export const saveWrites = () => writes // a test's count (main.ts' saveBurst, a rig's daemon only)
// R4: a full disk (ENOSPC, a quota's EDQUOT) no longer throws out of whatever saved: the state stays in memory, the view
// says so (diskFull: the bytes free), and it's written at the next save and every 30 s (main.ts' diskTick) until one
// works. Any other error is thrown as before. <data>/test-disk-full: a test's full disk (a rig's daemon only)
let diskFull: { free: number } | undefined
export const diskFullNow = () => diskFull
// P0: every other failure (a read-only disk, EACCES, EIO): kept in memory as a full disk is, said in the view
let saveErr: { code: string; message: string } | undefined
export const saveErrNow = () => saveErr
const slow = { n: 0, worst: 0, told: 0, most: 0 }
const timed = { bytes: 0, json: 0, disk: 0, over: 0 } // the last write's size and times, and how many held the thread over SLOW_MS
export const saveSaid = () => (timed.bytes ? { text: `state.json: ${(timed.bytes / 1e6).toFixed(1)} MB, ${Math.round(timed.json)} ms to make and ${Math.round(timed.disk)} ms on the disk; since Laki started ${timed.over} held it over ${SLOW_MS} ms, ${Math.round(slow.most)} ms at worst`, ...(timed.over > 0 && { slow: true as const }) } : undefined)
let gen = 0 // the newest write's number
let last = '' // its text. ponytail: kept in memory, a state's size
let flying: Promise<boolean> | undefined
let after: Promise<boolean> | undefined // the one that starts as it ends

export function save() {
  if (stopped || pending) return
  pending = setTimeout(() => void queue(), SAVE_MS)
  pending.unref()
}
// what the caller changed is on disk as this ends (or diskFull, saveErr says why not): the write waiting starts now, or
// the one under way or next has it already
export const saveFlush = (): Promise<unknown> | undefined => (pending ? queue() : (after ?? flying))
function queue(): Promise<boolean> {
  clearTimeout(pending)
  pending = undefined
  const go = () => (flying = writeLater().finally(() => (flying = undefined)))
  return flying ? (after ??= flying.then(() => ((after = undefined), go()))) : go()
}
// shutdown's: the last one now, none after (a restore's state.json moves in as the daemon ends)
export const saveStop = () => {
  try {
    if ((pending || flying || after /* R384: due, in the moment between two writes */ || diskFull || saveErr) && !saveNow()) rescue()
  } finally {
    stopped = true // a failed last write too: nothing after it writes over a restore's state.json
  }
}
// the last write failed: the state, compact, where it may still fit (beside state.json, else the temp folder), said loudly
function rescue() {
  const why = diskFull ? 'the disk is full' : `${saveErr?.code}: ${saveErr?.message}`
  try {
    envStash(state) // the failed write may have stopped before it: a secret set since then goes to the Keychain, not the dump
  } catch {}
  for (const to of [`${statePath}.unsaved-${Date.now()}.json`, join(tmpdir(), `laki-state-unsaved-${process.pid}-${Date.now()}.json`)])
    try {
      writeFileSync(to, envJson(state), { mode: 0o600, flag: 'wx' })
      const said = `Laki: state.json not saved as it stopped (${why}). What it held is in ${to}: ${to.startsWith(statePath) ? 'Laki offers to put it back as it starts again' : `put it back as ${statePath} once that folder is writable`}`
      log(said), process.stderr.write(`${said}\n`)
      return
    } catch {}
  const lost = `Laki: state.json not saved as it stopped (${why}), and no copy could be written: what changed since the last save is lost`
  log(lost), process.stderr.write(`${lost}\n`)
}

// R6: such a dump as state.json's reader would take it; one that isn't a state (cut short, not Laki's), or a newer
// Laki's: none
export function rescueRead(file: string): State | undefined {
  try {
    const s = JSON.parse(readFileSync(file, 'utf8')) as Partial<State> | null
    return s && Array.isArray(s.projects) && Array.isArray(s.workspaces) && Array.isArray(s.tabs) && (Number(s.v) || 0) <= STATE_V ? (s as State) : undefined
  } catch {
    return undefined
  }
}
// as the daemon starts (before it saves anything): the newest readable dump written after state.json was, else the one
// found at an earlier start and not answered yet. Only said: what's loaded stays, the user picks
export function rescueLook(had: Unsaved | undefined, root = dir): Unsaved | undefined {
  const at = (f: string) => statSync(join(root, f), { throwIfNoEntry: false })?.mtimeMs ?? 0
  const since = at('state.json')
  let names: string[] = []
  try {
    names = readdirSync(root).filter(f => /^state\.json\.unsaved-\d+\.json$/.test(f))
  } catch {}
  const found = names.map(file => ({ file, at: Math.round(at(file)), late: at(file) > since })).filter(x => x.late || x.file === had?.file).sort((x, y) => y.at - x.at).find(x => rescueRead(join(root, x.file)))
  return found && { file: found.file, at: found.at }
}

// the state as state.json has it: secret values into the Keychain, their names only here
function textNow() {
  const t0 = performance.now()
  state.v = STATE_V // R7
  envStash(state)
  const text = envJson(state)
  timed.json = performance.now() - t0
  timed.bytes = text.length
  return text
}
const testFull = () => {
  if (inRig() && existsSync(join(dir, 'test-disk-full'))) throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
}
// a name of its own each save (this pid and 4 random bytes): a second daemon, or a copy a crash left, never shares it
const tmpName = () => `${statePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
function saved(text: string) {
  last = text
  writes++
  if (diskFull || saveErr) (diskFull = saveErr = undefined), log('state saved again'), changed()
  return true
}
function unsaved(e: unknown) {
  const code = (e as NodeJS.ErrnoException).code ?? 'error'
  const first = !diskFull && !saveErr
  if (['ENOSPC', 'EDQUOT'].includes(code)) (diskFull = { free: freeBytes(dir) ?? 0 }), (saveErr = undefined)
  else (saveErr = { code, message: String((e as Error).message).split('\n')[0].slice(0, 200) }), (diskFull = undefined)
  if (first) log(`state not saved: ${diskFull ? 'the disk is full' : saveErr!.message} (kept in memory, tried again every 30 s)`), changed()
  return false
}

// true: on disk. false: not (diskFull or saveErr says why; changed() once as it starts failing), kept in memory
export function saveNow(): boolean {
  clearTimeout(pending)
  pending = undefined
  if (stopped) return false
  gen++ // one still being written steps back
  const t0 = performance.now()
  savedAt = Date.now()
  try {
    testFull()
    const text = textNow()
    const tmp = tmpName()
    const fd = openSync(tmp, 'wx', 0o600) // settings' env, the webhook's URL: yours alone
    try {
      try {
        writeFileSync(fd, text)
        fsyncSync(fd) // on disk before the rename: a crash then leaves the old file or the new one, never an empty one
      } finally {
        closeSync(fd)
      }
      renameSync(tmp, statePath)
    } catch (e) {
      rmSync(tmp, { force: true }) // a full disk, a failed write: no half a state.json left beside it
      throw e
    }
    syncDir(dir) // R7: the rename on disk too
    return saved(text)
  } catch (e) {
    return unsaved(e)
  } finally {
    took(performance.now() - t0)
  }
}
// its folder no longer writable, the half-made file can't go either: load clears it, and the write's own failure is what's said
const dropTmp = (tmp: string) => {
  try {
    rmSync(tmp, { force: true })
  } catch {}
}
// E81: the same, its disk work off the thread; never throws. true too when a later write has what this one had
async function writeLater(): Promise<boolean> {
  if (stopped) return false
  const n = ++gen
  savedAt = Date.now()
  let tmp = ''
  try {
    testFull()
    const text = textNow()
    took(timed.json)
    if (text === last && !diskFull && !saveErr && existsSync(statePath)) return true
    const t0 = performance.now()
    tmp = tmpName()
    const f = await open(tmp, 'wx', 0o600)
    try {
      await f.writeFile(text)
      await f.sync()
    } finally {
      await f.close()
    }
    if (inRig() && process.env.LAKI_TEST_SLOW_DISK) await new Promise(r => setTimeout(r, Number(process.env.LAKI_TEST_SLOW_DISK)))
    if (n !== gen) return dropTmp(tmp), true // saveNow wrote since, or Laki stops
    renameSync(tmp, statePath) // on the thread, right after the look: nothing gets between
    const d = await open(dir, 'r').catch(() => undefined) // as conn.ts syncDir
    await d?.sync().catch(() => {}).finally(() => d.close())
    timed.disk = performance.now() - t0
    return saved(text)
  } catch (e) {
    if (tmp) dropTmp(tmp)
    return n === gen ? unsaved(e) : true
  }
}

function took(ms: number) {
  slow.most = Math.max(slow.most, ms)
  if (ms <= SLOW_MS) return
  timed.over++
  slow.n++
  slow.worst = Math.max(slow.worst, ms)
  const now = Date.now()
  if (now - slow.told < 60_000) return
  log(`state.json: ${slow.n} save${slow.n === 1 ? '' : 's'} over ${SLOW_MS} ms ${slow.told ? 'in the last minute' : 'so far'}, the worst ${Math.round(slow.worst)} ms`)
  Object.assign(slow, { n: 0, worst: 0, told: now })
}

// R7: a dated copy of each day's state.json (state.json.bak-YYYY-MM-DD), the BACKUPS newest kept; an unreadable or
// missing state.json loads the newest that reads (then 0.47's single state.json.bak): core's load
const BACKUPS = 7
const BAK = /^state\.json\.bak-\d{4}-\d{2}-\d{2}$/
export const backups = () => {
  try {
    return readdirSync(dir).filter(f => BAK.test(f)).sort().reverse().map(f => join(dir, f))
  } catch {
    return []
  }
}
// R255: its main lists are lists of objects, or not there (an older Laki's): anything else would stop load halfway, so it's
// an unreadable file, for a start, a dated copy and a restore (dataBackup.ts) alike. What's wrong, in words
const LISTS = ['projects', 'workspaces', 'tabs', 'schedules', 'runs', 'todos', 'reminders', 'flows', 'bots'] as const
export const stateBad = (s: object): string | undefined => {
  for (const k of LISTS) {
    const l = (s as Record<string, unknown>)[k]
    if (l === undefined) continue
    if (!Array.isArray(l)) return `${k} isn't a list`
    if (l.some(x => !x || typeof x !== 'object' || Array.isArray(x))) return `${k} has an entry that isn't an object`
  }
}
export class StateBad extends Error {}
export const readState = (p: string): State => {
  const s = JSON.parse(readFileSync(p, 'utf8'))
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('not an object')
  const bad = stateBad(s)
  if (bad) throw new StateBad(bad)
  return s
}
export function newestCopy(): { file: string; at: number; state: State } | undefined {
  for (const file of [...backups(), statePath + '.bak'])
    try {
      const { makingWs: _, ...state } = readState(file) // R191: one cut off then may be finished since, your work in its folder
      return { file, state, at: statSync(file).mtimeMs }
    } catch (e) {
      if (existsSync(file)) log(`${basename(file)}: ${(e as Error).message}`)
    }
}
// R117: today's, once: as state.json loads, and hourly while the daemon runs (main.ts' tidy; days on end without a start).
// The file as it's on disk, never the memory: secret values are null there; not while the last save failed
export function backupToday(now = Date.now()) {
  try {
    const d = new Date(now)
    const bak = `${statePath}.bak-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (existsSync(bak) || !existsSync(statePath) || diskFull || saveErr) return false
    const tmp = `${statePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp` // load clears one a crash left, as a save's
    try {
      copyFileSync(statePath, tmp)
      chmodSync(tmp, 0o600)
      renameSync(tmp, bak)
    } finally {
      rmSync(tmp, { force: true })
    }
    for (const old of backups().slice(BACKUPS)) rmSync(old, { force: true })
    return true
  } catch (e) {
    log(`state.json's backup: ${(e as Error).message}`)
    return false
  }
}
// the copies written as they were: their secret values null too, the Keychain has them
export function scrubCopies() {
  for (const f of [...backups(), statePath + '.bak'])
    try {
      const s = envScrub(readFileSync(f, 'utf8'))
      if (s) writeAtomic(f, s, 0o600) // a crash midway leaves the copy as it was, never half of one
    } catch {} // gone, or one that won't parse: left
}
