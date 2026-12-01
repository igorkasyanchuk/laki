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
import { randomBytes } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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
    saveFlush()
  } finally {
    stopped = true // a failed last write too: nothing after it writes over a restore's state.json
  }
}

export function saveNow() {
  clearTimeout(pending)
  pending = undefined
  if (stopped) return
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
    if (!['ENOSPC', 'EDQUOT'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
    const first = !diskFull
    diskFull = { free: freeBytes(dir) ?? 0 }
    if (first) log('state not saved: the disk is full (kept in memory, tried again every 30 s)'), changed()
    return
  } finally {
    took(performance.now() - t0)
  }
  if (diskFull) (diskFull = undefined), log('state saved again: the disk has room'), changed()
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
