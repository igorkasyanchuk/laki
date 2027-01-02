// R370: an extension's store file (<id>.kv.json), written by two: the daemon (widgetStore) and its script's helper
// (widgets.ts RUN_JS, which has this function by its text: so nothing from outside it but what it's given). One at a time,
// by a lock beside the file, held only while it's read, changed, checked and replaced, never over an ask. A writer that
// died leaves its lock to the next one. take: false while another writes (wait and ask again: WAIT_MS at most).
// No link is followed, neither read nor written through: one its sandboxed script left would have the daemon do it (F302);
// nor does a pipe left there hold the daemon (O_NONBLOCK: read as empty).
// ponytail: a holder stopped for 10 s (the Mac asleep right then) is taken for dead
type Fs = Pick<typeof import('node:fs'), 'constants' | 'linkSync' | 'mkdirSync' | 'readFileSync' | 'renameSync' | 'rmSync' | 'statSync' | 'writeFileSync'>
export function kvFile(fs: Fs, file: string, max: number) {
  const lock = file + '.lock'
  const text = (p: string) => fs.readFileSync(p, { encoding: 'utf8', flag: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK })
  const read = (): Record<string, unknown> => {
    let said = ''
    try {
      said = text(file)
    } catch (e) {
      if ((e as { code?: string }).code === 'ENOENT') return {}
      throw e
    }
    let o: unknown
    try {
      o = JSON.parse(said)
    } catch {}
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('its store is not JSON any more, so nothing was read or written: look at ' + file) // never started over
    return o as Record<string, unknown>
  }
  const take = (): boolean => {
    try {
      fs.mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true })
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' })
      return true
    } catch (e) {
      if ((e as { code?: string }).code !== 'EEXIST') throw e
    }
    try {
      const pid = Number(text(lock))
      let gone = Date.now() - fs.statSync(lock).mtimeMs > 10000
      try {
        if (pid) process.kill(pid, 0)
      } catch (e) {
        gone = gone || (e as { code?: string }).code === 'ESRCH'
      }
      if (!gone) return false
      const was = lock + '.' + process.pid
      fs.renameSync(lock, was) // one waiter's alone
      if (Number(text(was)) !== pid) fs.linkSync(was, lock) // a new writer's, taken meanwhile: given back
      fs.rmSync(was, { force: true })
    } catch {} // let go, or taken by another waiter, just now
    return false
  }
  const drop = () => fs.rmSync(lock, { force: true })
  // with it taken: read, changed, checked and put in its place whole
  const edit = (change: (o: Record<string, unknown>) => void) => {
    const o = read()
    change(o)
    const t = JSON.stringify(o)
    if (Buffer.byteLength(t) > max) throw new Error('its store is full: 1 MB at most')
    const tmp = file + '.' + process.pid
    fs.rmSync(tmp, { force: true })
    fs.writeFileSync(tmp, t, { mode: 0o600, flag: 'wx' })
    fs.renameSync(tmp, file)
  }
  return { read, take, drop, edit }
}
export const KV_TRY = 5 // ms between two tries
export const KV_TRIES = 600 // 3 s, then it says so
export const KV_BUSY = 'its store is being written by another run: try again'
