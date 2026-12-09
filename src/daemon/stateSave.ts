// state.json written, out of core.ts (test/docs.test.ts CORE_MAX); core re-exports save, saveNow, saveFlush and
// diskFullNow, as other modules import them from there. In core's cycle: nothing here reads another module's binding as
// it loads (test/load-order.test.ts).
//
// save() marks the state changed and writes it once, SAVE_MS later (one timer, unref'd): a burst of changes (a hook's, a
// scan's, about 225 callers) is one write. saveNow() writes at once: the timer's, saveFlush's (main.ts' call() after
// each RPC but the busy ones that only touch the view's state: an answer means it's on disk), saveStop's (shutdown,
// before a restore's staged state.json moves in: none after) and a crash's (uncaughtException). Each write's time:
// over SLOW_MS, counted and logged once a minute at most with the worst. ponytail: a kill -9 or a power cut within
// SAVE_MS of a change loses that change (the RPCs that changed it already wrote)
// A write that fails never throws: saveNow says false, the view says why (diskFull, else saveErr), main.ts' diskTick tries
// again every 30 s and the window's Retry save (saveRetry) at once. A last write that fails at shutdown: said on stderr,
// and the state dumped beside state.json (else in the temp folder) for you to put back by hand
import { randomBytes } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncDir } from '../shared/conn.ts'
import { STATE_V } from '../shared/update.ts'
import { changed, freeBytes, log, state, statePath } from './core.ts'
import { dir, inRig } from './dir.ts'
import { envJson, envStash } from './envKeys.ts'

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
const slow = { n: 0, worst: 0, told: 0 }

export function save() {
  if (stopped || pending) return
  pending = setTimeout(() => {
    try {
      saveNow()
    } catch (e) {
      log('state not saved', e) // the timer's: nobody to throw to (a caller's saveNow still throws)
    }
  }, SAVE_MS)
  pending.unref()
}
// one waiting: now (an RPC's answer, a crash)
export const saveFlush = () => void (pending && saveNow())
// shutdown's: the last one now, none after (a restore's state.json moves in as the daemon ends)
export const saveStop = () => {
  try {
    if ((pending || diskFull || saveErr) && !saveNow()) rescue()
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
      const said = `Laki: state.json not saved as it stopped (${why}). What it held is in ${to}: put it back as ${statePath} once that folder is writable`
      log(said), process.stderr.write(`${said}\n`)
      return
    } catch {}
  const lost = `Laki: state.json not saved as it stopped (${why}), and no copy could be written: what changed since the last save is lost`
  log(lost), process.stderr.write(`${lost}\n`)
}

// true: on disk. false: not (diskFull or saveErr says why; changed() once as it starts failing), kept in memory
export function saveNow(): boolean {
  clearTimeout(pending)
  pending = undefined
  if (stopped) return false
  const t0 = performance.now()
  savedAt = Date.now()
  try {
    if (inRig() && existsSync(join(dir, 'test-disk-full'))) throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
    // a name of its own each save (this pid and 4 random bytes): a second daemon, or a copy a crash left, never shares it
    const tmp = `${statePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
    const fd = openSync(tmp, 'wx', 0o600) // settings' env, the webhook's URL: yours alone
    try {
      try {
        state.v = STATE_V // R7
        envStash(state) // secret values into the Keychain: state.json has their names only
        writeFileSync(fd, envJson(state, 2))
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
    writes++
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? 'error'
    const first = !diskFull && !saveErr
    if (['ENOSPC', 'EDQUOT'].includes(code)) (diskFull = { free: freeBytes(dir) ?? 0 }), (saveErr = undefined)
    else (saveErr = { code, message: String((e as Error).message).split('\n')[0].slice(0, 200) }), (diskFull = undefined)
    if (first) log(`state not saved: ${diskFull ? 'the disk is full' : saveErr!.message} (kept in memory, tried again every 30 s)`), changed()
    return false
  } finally {
    took(performance.now() - t0)
  }
  if (diskFull || saveErr) (diskFull = saveErr = undefined), log('state saved again'), changed()
  return true
}

function took(ms: number) {
  if (ms <= SLOW_MS) return
  slow.n++
  slow.worst = Math.max(slow.worst, ms)
  const now = Date.now()
  if (now - slow.told < 60_000) return
  log(`state.json: ${slow.n} save${slow.n === 1 ? '' : 's'} over ${SLOW_MS} ms ${slow.told ? 'in the last minute' : 'so far'}, the worst ${Math.round(slow.worst)} ms`)
  Object.assign(slow, { n: 0, worst: 0, told: now })
}
