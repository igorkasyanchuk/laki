// The machine scan's worker (usageScan.ts: Settings › Usage › Count every agent chat on this Mac): every agent chat on
// this Mac that changed in the last USAGE_KEEP days, read only and parsed into records (share.ts UseRec), handed to the
// main thread a batch at a time; meters.ts' ledger there decides what counts (its owners) and keeps it. Nothing here
// writes anything. Its own build entry (out/main/usageScanWorker.js); imported outside a worker (tests, load order) it
// does nothing but export scan.
// - Claude: <config>/projects/<folder>/<session>.jsonl and <session>/subagents/*.jsonl (the session's: its chat).
// - Codex: <home>/sessions/**/rollout-*.jsonl, its chat the session_meta id, a spawned thread's its root parent's.
// - Pi: <its agent folder>/sessions/--<folder>--/<time>_<session>.jsonl, its chat the session id (share.ts piDir).
// - Grok: ~/.grok/sessions/<its folder, encoded>/<id>/usage.json, whole. Antigravity: each conversations/<id>.db, OpenCode:
//   its opencode.db, only the rows past the last one counted (agentUsage.ts agyRead, ocRead).
// Each file's { size, mtime, ctime, ino, pos } (usage-scan-v1.json): unchanged, skipped; the same inode and bigger, read on
// from pos (a codex rollout with its running totals and model as they were there); any other change read again from 0
// (the ledger's keys count a record seen again nowhere). 4 files at a time, paced to RATE on average (Orca's: a cold scan
// must not take the disk an agent works on; a small one never waits).
// An SSH host's (host, ssh: usageScan.ts hostScan): its Claude and Codex transcripts listed by one command through the
// host's connection (find and stat there: GNU's or BSD's), each one that changed read from where it was by another
// (tail -c and head -c, a window at a time), parsed here as this Mac's are; only records leave the worker (the text is
// never kept), their cwd host:path. ponytail: Claude and Codex there only (Pi's, Grok's and the DBs need more than sh)
import { execFile } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { agyRead, grokParse, ocRead } from './agentUsage.ts'
import { meterNew, meterOf, type UseRec } from './share.ts'

// pos: bytes read (whole lines), a DB's last rowid; chat, cwd: whose and where, as last read; id, parent: a codex
// rollout's session_meta (its thread, the one that spawned it); total, model: a codex rollout's running totals and model
// at pos (its next token_count counts what grew since)
export type FileState = { size: number; mtime: number; ctime: number; ino: number; pos: number; chat?: string; cwd?: string; id?: string; parent?: string; total?: Record<string, number>; model?: string }
export type ScanIn = { claude: string[]; codex: string[]; pi?: string[]; grok?: string; agy?: string; agyCwd?: Record<string, string>; oc?: string; files: Record<string, FileState>; since: number; rate?: number; host?: string; ssh?: string[] } // ssh: an SSH host's argv before the command (its connection's options and the host)
export type ScanOut = { recs: UseRec[]; files: Record<string, FileState | null> } // null: gone (not seen this scan)
export const RATE = 32 << 20 // bytes a second, on average
const BATCH = 4
const CHUNK = 1 << 20
const LINE_MAX = 128 << 20 // ponytail: a line past this (a pasted video?) is skipped whole

// Orca's pacing: the bytes read so far at rate, paused for what's ahead; a debt past 5 s forgiven, under 50 ms not waited
export type Budget = { take: (n: number) => Promise<void> }
export function budgetOf(rate = RATE): Budget {
  let at = Date.now()
  let bytes = 0
  return {
    async take(n) {
      bytes += n
      const due = (bytes / rate) * 1000 - (Date.now() - at)
      if (due > 5000) at -= due - 5000
      const wait = Math.min(due, 5000)
      if (wait >= 50) await new Promise(r => setTimeout(r, wait))
    },
  }
}

type Job = { file: string; agent: 'claude' | 'codex' | 'pi' | 'grok' | 'gemini' | 'opencode'; chat?: string; cwd?: string }
const ls = async (d: string) => readdir(d, { withFileTypes: true }).catch(() => [])
const real = new Map<string, string>()
// a folder resolved (/tmp: /private/tmp); one gone since, its nearest folder that's still there and the rest as said
const realOf = (p: string): string => {
  if (!real.has(p)) {
    let r: string
    try {
      r = realpathSync(p)
    } catch {
      const up = dirname(p)
      r = up === p ? p : join(realOf(up), basename(p))
    }
    if (real.size > 5000) real.clear()
    real.set(p, r)
  }
  return real.get(p)!
}
const CWD = /"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/g
// the last cwd a chunk names (claude's every line, codex's session_meta and turn_context); a host's as host:path, as is
function cwdIn(text: string, host?: string): string | undefined {
  let last: string | undefined
  for (const m of text.matchAll(CWD)) last = m[1]
  if (last === undefined) return
  try {
    const p = JSON.parse(`"${last}"`)
    return host ? `${host}:${p}` : realOf(p)
  } catch {}
}

// a host's: its command through ssh (the script on stdin, never on its command line), its output as bytes
const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const HOST_TIMEOUT = 60_000
const onHost = (ssh: string[], script: string) =>
  new Promise<Buffer>((resolve, reject) => {
    const p = execFile('ssh', [...ssh, 'sh -s'], { encoding: 'buffer', timeout: HOST_TIMEOUT, maxBuffer: 64 << 20 }, (e, out) => (e ? reject(e) : resolve(out)))
    p.stdin!.on('error', () => {})
    p.stdin!.end(script)
  })
// a file's bytes from pos: this Mac's by its handle, a host's a window at a time through ssh
type Src = { read: (buf: Buffer, n: number, pos: number) => Promise<number>; close: () => Promise<unknown> }
const WINDOW = 8 << 20
function hostSrc(ssh: string[], file: string): Src {
  let at = 0
  let got: Buffer = Buffer.alloc(0)
  return {
    async read(buf, n, pos) {
      if (pos < at || pos + n > at + got.length) (got = await onHost(ssh, `tail -c +${pos + 1} ${sq(file)} | head -c ${Math.max(n, WINDOW)}\n`)), (at = pos)
      return got.copy(buf, 0, pos - at, Math.min(got.length, pos - at + n))
    },
    close: async () => {},
  }
}
// a host's transcripts changed in the days kept: one find there, each with its inode, size, time and birth time (GNU's
// stat, else BSD's)
async function hostJobs(i: ScanIn, stats: Map<string, Stat>): Promise<Job[]> {
  const days = Math.ceil((Date.now() - i.since) / 864e5) + 1
  const dirs = [...i.claude.map(r => `${r}/projects`), ...i.codex.map(r => `${r}/sessions`)].map(sq).join(' ')
  const find = `find -H "$@" -maxdepth 5 -type f -name '*.jsonl' -mtime -${days} -exec stat`
  const out = await onHost(i.ssh!, `set --; for d in ${dirs}; do [ -d "$d" ] && set -- "$@" "$d"; done; [ $# -gt 0 ] || exit 0\nif stat -c %i / >/dev/null 2>&1; then ${find} -c '%i %s %Y %W %n' {} +; else ${find} -f '%i %z %m %B %N' {} +; fi\n`)
  const jobs: Job[] = []
  for (const l of out.toString('utf8').split('\n')) {
    const m = /^(\d+) (\d+) (\d+) (\S*) (\/.+)$/.exec(l) // birth: a number, 0 or - when the filesystem keeps none
    if (!m) continue
    const f = m[5]
    stats.set(f, { size: +m[2], mtime: +m[3] * 1000, ctime: +m[3] * 1000, ino: +m[1], born: (Number(m[4]) || 0) * 1000 })
    const cl = i.claude.find(r => f.startsWith(`${r}/projects/`))
    const rel = cl ? f.slice(cl.length + 10).split('/') : []
    if (rel.length === 2) jobs.push({ file: f, agent: 'claude', chat: rel[1].slice(0, -6) })
    else if (rel.length === 4 && rel[2] === 'subagents') jobs.push({ file: f, agent: 'claude', chat: rel[1] })
    else if (i.codex.some(r => f.startsWith(`${r}/sessions/`)) && basename(f).startsWith('rollout-')) jobs.push({ file: f, agent: 'codex' })
  }
  return jobs.sort((a, b) => (a.file < b.file ? -1 : 1)) // by name (a codex rollout's: its time) where no birth time is kept: scan's sort is stable
}

async function jobs(i: ScanIn): Promise<Job[]> {
  const out: Job[] = []
  for (const root of i.claude) {
    const projects = join(root, 'projects')
    for (const d of await ls(projects)) {
      if (!d.isDirectory()) continue
      for (const e of await ls(join(projects, d.name))) {
        if (e.isFile() && e.name.endsWith('.jsonl')) out.push({ file: join(projects, d.name, e.name), agent: 'claude', chat: e.name.slice(0, -6) })
        else if (e.isDirectory()) for (const s of await ls(join(projects, d.name, e.name, 'subagents'))) if (s.isFile() && s.name.endsWith('.jsonl')) out.push({ file: join(projects, d.name, e.name, 'subagents', s.name), agent: 'claude', chat: e.name })
      }
    }
  }
  for (const root of i.codex) {
    const walk = async (d: string, depth: number): Promise<void> => {
      for (const e of await ls(d)) {
        if (e.isDirectory() && depth < 3) await walk(join(d, e.name), depth + 1)
        else if (e.isFile() && e.name.startsWith('rollout-') && e.name.endsWith('.jsonl')) out.push({ file: join(d, e.name), agent: 'codex' })
      }
    }
    const at = out.length
    await walk(join(root, 'sessions'), 0)
    out.splice(at, out.length - at, ...out.slice(at).sort((a, b) => (a.file < b.file ? -1 : 1))) // by name (its time): a thread before the ones it spawned
  }
  for (const root of i.pi ?? [])
    for (const d of await ls(root))
      if (d.isDirectory()) for (const e of await ls(join(root, d.name))) if (e.isFile() && /_[\w-]+\.jsonl$/.test(e.name)) out.push({ file: join(root, d.name, e.name), agent: 'pi', chat: e.name.slice(e.name.lastIndexOf('_') + 1, -6) })
  if (i.grok)
    for (const d of await ls(i.grok)) {
      if (!d.isDirectory()) continue
      let cwd: string | undefined
      try {
        cwd = realOf(decodeURIComponent(d.name))
      } catch {}
      for (const e of await ls(join(i.grok, d.name))) if (e.isDirectory()) out.push({ file: join(i.grok, d.name, e.name, 'usage.json'), agent: 'grok', chat: e.name, cwd })
    }
  if (i.agy) for (const e of await ls(i.agy)) if (e.isFile() && e.name.endsWith('.db')) (id => out.push({ file: join(i.agy!, e.name), agent: 'gemini', chat: id, cwd: i.agyCwd?.[id] && realOf(i.agyCwd[id]) }))(e.name.slice(0, -3))
  if (i.oc) out.push({ file: i.oc, agent: 'opencode' })
  return out
}

const sqlite = (j: Job) => j.agent === 'gemini' || j.agent === 'opencode'
type Stat = { size: number; mtime: number; ctime: number; ino: number; born?: number } // born: a host's birth time, its listing's
// a file's (a DB's: with its WAL) size, times and inode; none: gone
async function statOf(j: Job): Promise<Stat | undefined> {
  const s = await stat(j.file).catch(() => undefined)
  if (!s) return
  const w = sqlite(j) ? await stat(`${j.file}-wal`).catch(() => undefined) : undefined
  return { size: s.size + (w?.size ?? 0), mtime: Math.max(s.mtimeMs, w?.mtimeMs ?? 0), ctime: Math.max(s.ctimeMs, w?.ctimeMs ?? 0), ino: s.ino }
}

// a claude, codex or pi transcript from pos on, whole lines, through share.ts' meterOf (each answer's key and parts as the
// tab's meter has them), its records onto out
async function jsonl(j: Job, st: { size: number }, from: number, was: FileState | undefined, budget: Budget, out: UseRec[], i: Pick<ScanIn, 'host' | 'ssh'> = {}): Promise<Partial<FileState>> {
  const fh: Src = i.ssh ? hostSrc(i.ssh, j.file) : await open(j.file, 'r').then(h => ({ read: (buf, n, pos) => h.read(buf, 0, n, pos).then(r => r.bytesRead), close: () => h.close() }))
  const m = meterNew()
  if (from && was) (m.total = was.total), (m.model = was.model)
  let pos = from
  let cwd = from ? was?.cwd : undefined
  let id = was?.id
  let parent = was?.parent
  const chat = j.chat ?? id ?? ''
  const owns = (key: string, day: string, model: string, p: Record<string, number>) => (out.push({ chat, agent: j.agent, key, day, model, p, ...(cwd && { cwd }) }), true)
  try {
    let n = CHUNK
    let buf = Buffer.allocUnsafe(Math.min(n, st.size - pos)) // one a file, bigger only for a longer line
    while (pos < st.size) {
      const want = Math.min(n, st.size - pos)
      if (buf.length < want) buf = Buffer.allocUnsafe(want)
      const bytesRead = await fh.read(buf, want, pos)
      if (!bytesRead) break
      await budget.take(bytesRead)
      const cut = buf.subarray(0, bytesRead).lastIndexOf(10) + 1
      if (!cut) {
        if (pos + bytesRead >= st.size) break // the last line, half written: next time
        if (n < LINE_MAX) n *= 2 // a long line: a bigger read
        else pos += bytesRead // past LINE_MAX: skipped (the rest of it is cut off, its next line's start then)
        continue
      }
      n = CHUNK
      const text = buf.subarray(0, cut).toString('utf8')
      if (j.agent === 'codex' && pos === 0) {
        try {
          const p = JSON.parse(text.slice(0, text.indexOf('\n')))?.payload
          if (typeof p?.id === 'string') id = p.id
          const pt = p?.source?.subagent?.thread_spawn?.parent_thread_id
          if (typeof pt === 'string') parent = pt
        } catch {}
      }
      cwd = cwdIn(text, i.host) ?? cwd
      const before = out.length
      meterOf(j.agent, text, m, Date.now(), owns)
      if (j.agent === 'codex' && !j.chat) for (let k = before; k < out.length; k++) out[k].chat = id ?? '' // its own id; a spawned thread's root: scan's
      if (cwd) for (let k = before; k < out.length; k++) out[k].cwd = cwd
      pos += cut
    }
  } finally {
    await fh.close()
  }
  return { pos, chat: j.chat ?? id, cwd, id, parent, ...(j.agent === 'codex' && { total: m.total, model: m.model }) }
}

// every file that changed, a batch at a time: its records and its new state handed to post (a throw there stops the
// scan: what was posted stands, the rest is read next time)
export async function scan(i: ScanIn, post: (o: ScanOut) => void | Promise<void>, budget = budgetOf(i.rate)) {
  const stats = new Map<string, Stat>() // a host's, from its listing
  const all = i.ssh ? await hostJobs(i, stats) : await jobs(i)
  const seen = new Set(all.map(j => j.file))
  const gone: Record<string, null> = {}
  for (const f of Object.keys(i.files)) if (!seen.has(f)) gone[f] = null
  if (Object.keys(gone).length) await post({ recs: [], files: gone })
  // a codex thread's chat: its root's (the thread that spawned it, up), by every rollout's id seen
  const byId = new Map<string, FileState>()
  for (const s of Object.values(i.files)) if (s.id) byId.set(s.id, s)
  const root = (id: string) => {
    let at = id
    for (let k = 0; k < 20 && byId.get(at)?.parent; k++) at = byId.get(at)!.parent!
    return at
  }
  // the oldest first (birth time, else mtime): a chat before its forks and resumes, whose copies of its answers are its
  const born = new Map<string, number>()
  await Promise.all(all.map(async j => born.set(j.file, i.ssh ? (s => s.born || s.mtime)(stats.get(j.file)!) : (s => (s ? s.birthtimeMs || s.mtimeMs : 0))(await stat(j.file).catch(() => undefined)))))
  all.sort((a, b) => born.get(a.file)! - born.get(b.file)!)
  for (let b = 0; b < all.length; b += BATCH) {
    const per: UseRec[][] = [] // each file's at its place in the batch: a chat's before its fork's, whichever read ends first
    const files: Record<string, FileState> = {}
    await Promise.all(
      all.slice(b, b + BATCH).map(async (j, k) => {
        const st = i.ssh ? stats.get(j.file) : await statOf(j)
        const was = i.files[j.file]
        if (!st || (!was && st.mtime < i.since)) return // gone, or untouched since before the days kept
        if (was && was.ino === st.ino && was.size === st.size && was.mtime === st.mtime && was.ctime === st.ctime) return // unchanged
        const on = !!was && was.ino === st.ino && st.size > was.size // grown: read on
        const from = on ? was!.pos : 0
        const mine: UseRec[] = []
        let got: Partial<FileState> | undefined
        try {
          if (j.agent === 'claude' || j.agent === 'codex' || j.agent === 'pi') got = await jsonl(j, st, from, on ? was : undefined, budget, mine, i)
          else if (j.agent === 'grok') {
            await budget.take(st.size)
            if (st.size < 8 << 20) mine.push(...grokParse(await readFile(j.file, 'utf8'), j.chat!, j.cwd))
            got = { pos: st.size, chat: j.chat, cwd: j.cwd }
          } else {
            const r = j.agent === 'gemini' ? agyRead(j.file, on ? was!.pos : 0, j.chat, j.cwd) : ocRead(j.file, undefined, on ? was!.pos : 0)
            if (!r) return
            mine.push(...r.recs)
            got = { pos: r.last, chat: j.chat, cwd: j.cwd }
          }
        } catch {
          return // unreadable now: next time
        }
        const s: FileState = { ...st, born: undefined, ...got } as FileState // born: the listing's, not kept
        if (s.id) byId.set(s.id, s)
        files[j.file] = s
        per[k] = mine
      }),
    )
    const recs = per.flat()
    for (const r of recs) if (r.agent === 'codex') r.chat = root(r.chat)
    for (const s of Object.values(files)) if (s.id && s.parent) s.chat = root(s.id)
    if (recs.length || Object.keys(files).length) await post({ recs, files })
  }
}

if (parentPort) {
  const port = parentPort
  void scan(workerData as ScanIn, o => port.postMessage(o)).then(
    () => port.postMessage({ done: true }),
    e => port.postMessage({ done: true, error: String(e?.message ?? e) }),
  )
}
