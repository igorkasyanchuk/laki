// R254: a restore cut off by a power cut or a kill. apply (dataBackup.ts) writes <data>/restore.json before the first
// rename and takes it away last; the next start, under the lock and before anything reads the data (main.ts), ends what
// it finds: phase moving (the data's own names) goes back, told from what is on disk; storage (the names are all in,
// the workspaces' files still going) goes on to its end; done: only tidied. What it can't tell apart it leaves as it is,
// both folders named in the log and in one notice
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { BACKUP_KEEP, dir } from './dir.ts'

const FILE = join(dir, 'restore.json')
// names: what goes; had: those here before it; staged: those the backup has
type Mark = { v: 1; stage: string; aside: string; names: string[]; had: string[]; staged: string[]; phase: 'moving' | 'storage' | 'done' }
const log = (s: string) => console.log(new Date().toISOString(), s) // core's state isn't loaded yet
const has = (...p: string[]) => {
  try {
    return !!lstatSync(join(...p), { throwIfNoEntry: false })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOTDIR') return false // under a file: Finder's .DS_Store among the bots
    throw e
  }
}
const holds = (d: string) => has(d) && readdirSync(d, { recursive: true, withFileTypes: true }).some(e => !e.isDirectory())

export function markRestore(stage: string, aside: string, names: readonly string[]) {
  const m: Mark = { v: 1, stage, aside, names: [...names], had: names.filter(n => has(dir, n)), staged: names.filter(n => has(stage, n)), phase: 'moving' }
  const write = () => writeAtomic(FILE, JSON.stringify(m), 0o600)
  write()
  return { phase: (p: Mark['phase']) => ((m.phase = p), write()), end: () => rmSync(FILE, { force: true }) }
}

// what this file says, its two folders and every name ones Laki makes, in the data folder itself
function read(): Mark {
  const m = JSON.parse(readFileSync(FILE, 'utf8')) as Mark
  const own = (p: unknown, name: RegExp) => typeof p === 'string' && dirname(p) === dir && name.test(basename(p)) && p === join(dir, basename(p)) && !lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()
  const list = (l: unknown) => Array.isArray(l) && l.every(n => BACKUP_KEEP.includes(n))
  if (m?.v !== 1 || !own(m.stage, /^\.restore-\w+$/) || !own(m.aside, /^backup-before-restore-[\w-]+$/) || ![m.names, m.had, m.staged].every(list) || !['moving', 'storage', 'done'].includes(m.phase)) throw new Error("isn't one Laki wrote")
  return m
}

function takeBack({ stage, aside, names, had, staged }: Mark) {
  const came = (n: string) => staged.includes(n) && !has(stage, n) && has(dir, n) // the backup's, moved in
  // every name judged before one moves. Here before, and now only here while the backup's is nowhere: whose is it?
  const unsure = names.filter(n => (had.includes(n) && !has(aside, n) && (!has(dir, n) || came(n))) || (has(aside, n) && has(dir, n) && !came(n)))
  if (unsure.length) throw new Error(`can't tell whose ${unsure.join(', ')} is`)
  for (const n of [...names].reverse()) {
    if (came(n)) {
      if (n === 'bots' && has(aside, n)) for (const id of readdirSync(join(aside, n))) for (const f of ['.vault', 'work']) if (has(dir, n, id, f) && has(aside, n, id) && !has(aside, n, id, f)) renameSync(join(dir, n, id, f), join(aside, n, id, f)) // moveIn kept them for the same bot; no backup has one
      mkdirSync(stage, { recursive: true, mode: 0o700 })
      renameSync(join(dir, n), join(stage, n))
    }
    if (has(aside, n)) renameSync(join(aside, n), join(dir, n))
  }
  // a bot's that moveIn itself couldn't put back (R252): in the stage, which goes next, and no backup has one. In its place now, or this throws and both folders stay
  if (names.includes('bots') && has(stage, 'bots')) for (const id of readdirSync(join(stage, 'bots'))) for (const f of ['.vault', 'work']) if (has(stage, 'bots', id, f)) renameSync(join(stage, 'bots', id, f), join(dir, 'bots', id, f))
}

let said: { title: string; text: string } | undefined
export const resumeSaid = () => said
// finish: dataBackup.ts' second half (the workspaces' files), its state not loaded yet
export function restoreResume(finish: (stage: string, aside: string) => void) {
  if (!existsSync(FILE)) return
  let m: Mark | undefined
  let but = '' // the workspaces' files still in aside: only the names are taken back
  try {
    m = read()
    if (m.phase === 'moving') {
      takeBack(m)
      if (holds(m.aside)) but = `, but for what is in ${m.aside}`
      said = { title: "A restore didn't finish", text: `Laki stopped while it ran, so your data is as it was before it${but}. The backup is untouched: restore it again.` }
      if (!but) rmSync(m.aside, { recursive: true, force: true })
    } else if (m.phase === 'storage') finish(m.stage, m.aside)
    rmSync(m.stage, { recursive: true, force: true })
    rmSync(FILE, { force: true })
    log(`restore cut off: ${m.phase === 'moving' ? `taken back, the data is as it was${but}` : `finished; what was here is in ${m.aside}`}`)
  } catch (e) {
    const where = m ? `: see ${m.aside} (what was here) and ${m.stage} (the backup's)` : ''
    said = { title: "A restore didn't finish", text: `Laki couldn't end it nor take it back (${(e as Error).message}), and moved nothing more${where}.` }
    log(`restore cut off: ${(e as Error).message}${where}`)
    if (m?.phase === 'moving') // not tried again at a later start: what you did since would go with the backup's. Both folders stay
      try {
        rmSync(FILE, { force: true })
      } catch {}
  }
}
