// R188: the data as it was before a new version of Laki first touched it. The daemon's first start as another version
// (<data>/last-version) clones BACKUP_KEEP's names, state.json among them, into <data>/before-<old version> before the
// state is read: clonefile on APFS, reflinks on btrfs and XFS, else a copy (LIMIT_MS at most; past it, as laki backup's
// .tgz once Laki is up: beforeLate). A .part until it's whole; the newest KEPT stay. laki restore and Settings' Go back
// take one (dataBackup.ts dataRestore). No link is followed or kept, nothing dataBackup.ts leaves out goes in (bots'
// vaults, their work folders), and no agent reads one (DATA_SECRETS). Under 1 GB free: none, said in the log
import { constants, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { VERSION } from '../shared/version.ts'
import { BACKUP_KEEP, dir, inRig } from './dir.ts'

// what a backup never carries (dataBackup.ts' tar --exclude patterns; writeAtomic's own, a store set aside, …)
export const SKIP = ['*.tmp', '*.broken-*', '*.unread-*', '._*', 'bots/*/.vault', '*/.vault', 'bots/*/work', 'widget-data/laki', 'widget-data/*.log', 'widget-data/*.log.1', 'widget-data/*.history']
const SKIPPED = new RegExp(`^(?:${SKIP.map(p => `(?:.*/)?${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}`).join('|')})$`)
const NAME = /^before-[\w.+-]+$/
const KEPT = 2
const LIMIT_MS = 5_000 // the app gives a daemon 10 s to come up (conn.ts ensureDaemon), this among them
const FREE = 1 << 30
const log = (s: string) => console.log(new Date().toISOString(), s) // core's isn't there yet
export type BeforeCopy = { name: string; from: string; made: number; tgz?: true }

const meta = (name: string): BeforeCopy | undefined => {
  try {
    const m = JSON.parse(readFileSync(join(dir, name, 'manifest.json'), 'utf8')) as { laki?: unknown; made?: unknown }
    return { name, from: String(m.laki ?? ''), made: Number(m.made) || 0, ...(existsSync(join(dir, name, 'data.tgz')) && { tgz: true as const }) }
  } catch {
    return undefined
  }
}
// the copies there are, newest first
export const beforeCopies = (): BeforeCopy[] =>
  readdirSync(dir).filter(n => NAME.test(n) && !n.endsWith('.part') && lstatSync(join(dir, n)).isDirectory()).flatMap(n => meta(n) ?? []).sort((a, b) => b.made - a.made)
// one of them by its name (laki restore before-0.112.0)
export const beforeCopy = (ref: unknown) => (typeof ref === 'string' ? beforeCopies().find(c => c.name === ref || join(dir, c.name) === ref) : undefined)

// BACKUP_KEEP's names from one folder to another; until: past it, it throws
export function cloneData(from: string, to: string, until = Infinity) {
  for (const name of BACKUP_KEEP) {
    if (!lstatSync(join(from, name), { throwIfNoEntry: false })) continue
    cpSync(join(from, name), join(to, name), {
      recursive: true,
      mode: constants.COPYFILE_FICLONE,
      preserveTimestamps: true,
      filter: src => {
        if (Date.now() > until) throw new Error(`not done in ${LIMIT_MS / 1000} s`)
        const st = lstatSync(src, { throwIfNoEntry: false })
        return !!st && (st.isFile() || st.isDirectory()) && !SKIPPED.test(relative(from, src))
      },
    })
  }
}
const prune = () => {
  for (const c of beforeCopies().slice(KEPT)) rmSync(join(dir, c.name), { recursive: true, force: true })
}
let late: string | undefined
// main.ts, once the lock is this daemon's and before the state is read
export function beforeUpdate(version = VERSION) {
  const file = join(dir, 'last-version')
  try {
    for (const n of readdirSync(dir)) if (/^before-.*\.part$/.test(n)) rmSync(join(dir, n), { recursive: true, force: true }) // one cut short
    const last = existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
    if (last === version) return
    if (existsSync(join(dir, 'state.json'))) copy(/^[\w.+-]{1,40}$/.test(last) ? last : 'earlier', version) // earlier: a Laki before this file
  } catch (e) {
    log(`before ${version}: ${(e as Error).message}`) // never in the way of the start
  }
  try {
    writeFileSync(file, version, { mode: 0o600 })
  } catch (e) {
    log(`last-version: ${(e as Error).message}`)
  }
}
function copy(from: string, version: string) {
  const s = statfsSync(dir)
  if (s.bavail * s.bsize < FREE || (inRig() && existsSync(join(dir, 'test-disk-full')))) return log(`before ${version}: under 1 GB free, no copy of the data as Laki ${from} left it`)
  const to = join(dir, `before-${from}`)
  const part = `${to}.part`
  const t = Date.now()
  try {
    mkdirSync(part, { mode: 0o700 })
    cloneData(dir, part, t + LIMIT_MS)
    const v = (JSON.parse(readFileSync(join(part, 'state.json'), 'utf8')) as { v?: unknown }).v
    writeFileSync(join(part, 'manifest.json'), JSON.stringify({ laki: from, stateV: typeof v === 'number' ? v : 0, made: t }), { mode: 0o600 })
    rmSync(to, { recursive: true, force: true }) // gone back and updated again: this one is the newer
    renameSync(part, to)
    prune()
    log(`the data as Laki ${from} left it is kept in ${to} (${Date.now() - t} ms)`)
  } catch (e) {
    rmSync(part, { recursive: true, force: true })
    log(`before ${version}: ${(e as Error).message}: no copy yet`)
    if (Date.now() - t >= LIMIT_MS) late = from
  }
}
// a disk with no clones and much data: laki backup's own, once Laki is up (main.ts)
export async function beforeLate(backup: (file: string) => Promise<unknown>) {
  if (!late) return
  const to = join(dir, `before-${late}`)
  const part = `${to}.part`
  try {
    mkdirSync(part, { recursive: true, mode: 0o700 })
    await backup(join(part, 'data.tgz'))
    writeFileSync(join(part, 'manifest.json'), JSON.stringify({ laki: late, made: Date.now() }), { mode: 0o600 })
    rmSync(to, { recursive: true, force: true })
    renameSync(part, to)
    prune()
  } catch (e) {
    rmSync(part, { recursive: true, force: true })
    log(`the data's copy before this update: ${(e as Error).message}`)
  }
}
