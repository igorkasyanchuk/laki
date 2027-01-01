// S113: what changed in a repo's extension since you last said yes to it. At a yes its files (the ones the hash covers) are
// copied to <data>/widget-trusted/<id>/ (0700, each file 0600): text up to FILE_MAX each and TOTAL_MAX in all, the others by
// their hash only. widgetWhat then starts with the changes (shared/widgetChanges.ts' words). It only helps reading: what a yes
// holds for is filesHash over the files on disk, never this copy. A copy that was touched shows nothing of itself: that file
// is read whole, as before
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readJson } from '../shared/conn.ts'
import type { WidgetSince } from '../shared/types.ts'
import { factsOf } from '../shared/widgetChanges.ts'
import { dir } from './dir.ts'
import { log } from './core.ts'
import type { Entry } from './widgets.ts'
import { eachHash, filesHash, ownFile } from './widgetTrust.ts'

const FILE_MAX = 256 << 10
const TOTAL_MAX = 2 << 20
const DIFFS = 30 // this many files' at most
const DIFF_MAX = 20_000 // a longer one isn't shown in part: its removed lines come first, and would hide what's new
type Kept = { at: number; files: Record<string, string> /* each one's whole hash */; text: string[] /* the ones copied */ }
const root = () => join(dir, 'widget-trusted')
export const sinceDir = (id: string) => join(root(), id)
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex') // whole: two files with the same 12 digits are seconds of work, and one would pass for the other
const hashesOf = (w: Entry) => eachHash(w, undefined, 64)
// a yes that went through (widgetSet): kept only while the files are still what was seen
export function sinceKeep(w: Entry, seen: string) {
  let tmp = ''
  try {
    mkdirSync(root(), { recursive: true, mode: 0o700 })
    tmp = mkdtempSync(join(root(), '.new-'))
    const files = hashesOf(w)
    const text: string[] = []
    let left = TOTAL_MAX
    for (const n of Object.keys(files)) {
      const b = ownFile(w, n)
      if (!b || b.length > FILE_MAX || b.length > left || b.includes(0)) continue
      if (hash(b) !== files[n]) return
      left -= b.length
      const to = join(tmp, 'files', n)
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
      writeFileSync(to, b, { mode: 0o600 })
      text.push(n)
    }
    writeFileSync(join(tmp, 'kept.json'), JSON.stringify({ at: Date.now(), files, text } satisfies Kept), { mode: 0o600 })
    if (filesHash(w, true) !== seen) return
    rmSync(sinceDir(w.id), { recursive: true, force: true })
    renameSync(tmp, sinceDir(w.id))
  } catch (e) {
    log(`extension ${w.id}: its files as you turned it on not kept: ${(e as Error).message}`) // the next look shows all of it
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true })
  }
}

export function sinceOf(w: Entry): WidgetSince | undefined {
  const d = sinceDir(w.id)
  const k = readJson<Kept>(join(d, 'kept.json'))
  if (!k || typeof k.at !== 'number' || !k.files || !Array.isArray(k.text)) return
  const now = hashesOf(w)
  const copy = (n: string) => {
    try {
      const b = k.text.includes(n) ? readFileSync(join(d, 'files', n)) : undefined
      return b && hash(b) === k.files[n] ? b.toString('utf8') : undefined
    } catch {
      return undefined
    }
  }
  let diffs = 0
  const files = [...new Set([...Object.keys(k.files), ...Object.keys(now)])].sort().flatMap((name): WidgetSince['files'] => {
    if (k.files[name] === now[name]) return []
    if (!(name in now)) return [{ name, state: 'removed' }]
    if (!(name in k.files)) return [{ name, state: 'added' }]
    const diff = copy(name) !== undefined && diffs++ < DIFFS ? diffOf(w, join(d, 'files', name), name) : undefined
    return [{ name, state: 'changed', ...(diff && { diff }) }]
  })
  const head = w.file ?? 'widget.json'
  const json = (t: string | undefined) => {
    try {
      return JSON.parse(t ?? '') as Record<string, unknown>
    } catch {
      return undefined // a one-file extension's head is a comment, or the copy isn't one
    }
  }
  const was = json(copy(head))
  return { at: k.at, files, facts: was ? factsOf(was, w.m as Record<string, unknown>) : [] }
}
// git's own diff of the two, with no config, attribute, external diff or textconv of anyone's to run
function diffOf(w: Entry, was: string, name: string): string | undefined {
  try {
    const b = ownFile(w, name)
    if (!b || b.length > FILE_MAX || b.includes(0)) return
    execFileSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.attributesFile=/dev/null', 'diff', '--no-index', '--no-ext-diff', '--no-textconv', '--no-color', '--text', '--', was, '-'], {
      cwd: root(), input: b, encoding: 'utf8', timeout: 5000, maxBuffer: 4 << 20, stdio: ['pipe', 'pipe', 'ignore'],
      env: { PATH: process.env.PATH, HOME: '/var/empty', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CEILING_DIRECTORIES: dirname(root()) },
    })
    return
  } catch (e) {
    const { status, stdout } = e as { status?: number; stdout?: string } // 1: they differ
    const at = status === 1 ? (stdout ?? '').indexOf('\n@@') : -1
    const t = at < 0 ? '' : stdout!.slice(at + 1).trimEnd()
    return t && t.length <= DIFF_MAX ? t : undefined
  }
}
