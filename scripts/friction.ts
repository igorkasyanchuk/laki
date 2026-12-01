// npm run friction -- <project> [--days 30] [--json]: the friction miner's first step, no model: what you keep correcting
// agents about in one project. Its chats (Claude Code's and Codex's transcripts run in the project's folder or one of
// its workspaces', Laki's state.json for which those are: LAKI_HOME or this Mac's data folder), the last --days days
// by file time; of each, your messages right after an agent's answer that open with a correction (CORRECTION: English
// and Ukrainian openers); each normalized (lower case, no paths, numbers or punctuation, no stop words) and grouped
// with near-duplicates (their word sets' overlap, Jaccard, at least SAME); the top 10 groups with their count and one
// example, redacted (share.ts redact: nothing that looks like a secret) and cut to 160 characters. It only reads:
// state.json and the transcripts, never writes anything, never asks a model. Not in check, test or dmg (its test:
// test/friction.test.ts, a rig's fake transcripts). ponytail: by file time, not each message's; a group's first
// message is its pattern (no centroid)
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, readJson } from '../src/shared/conn.ts'
import { chatOf, redact } from '../src/daemon/share.ts'
import { homeDir } from '../src/daemon/accounts.ts'

export const CORRECTION = /^(?:no[,.!]|nope\b|not like (?:this|that)|don['’]t\b|do not\b|i said\b|i told you\b|use\b.{1,60}\binstead\b|wrong\b|that['’]s not\b|ні[,.!\s]|не так(?=[\s,.!:;]|$)|я ж казав|я ж казала|не чіпай|не треба(?=[\s,.!:;]|$)|неправильно)/iu
const STOP = new Set('a an the and or but to of in on at for with is are was be it this that these those you i we me my your it\'s its as by from so do not no don\'t please just then there here what why how all any some again also only'.split(' '))
export const SAME = 0.5
export const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/`[^`]*`/g, ' ')
    .replace(/(?:~|\.{0,2})?\/?[\w.@-]+(?:\/[\w.@-]+)+|[\w-]+\.(?:[cm]?[jt]sx?|py|rb|go|rs|md|json|css|html|ya?ml|toml|sh)\b/g, ' ') // paths and file names
    .replace(/\d+/g, ' ')
    .replace(/[^\p{L}\s'’-]/gu, ' ')
    .split(/\s+/)
    .map(w => w.replace(/^['’-]+|['’-]+$/g, ''))
    .filter(w => w.length > 1 && !STOP.has(w))
const jaccard = (a: Set<string>, b: Set<string>) => (a.size || b.size ? [...a].filter(x => b.has(x)).length / new Set([...a, ...b]).size : 0)

type Said = { who: string; text: string }
// your corrections in one chat: a message of yours whose last answer before it (tools aside) is the agent's
export function corrections(said: Said[]): string[] {
  const out: string[] = []
  let last = ''
  for (const s of said) {
    if (s.who === 'tool' || s.who === 'screen') continue
    if (s.who === 'you' && last === 'agent' && CORRECTION.test(s.text.trim())) out.push(s.text.trim())
    last = s.who
  }
  return out
}
export type Group = { n: number; words: string[]; example: string }
export function groups(texts: string[]): Group[] {
  const gs: { set: Set<string>; n: number; example: string }[] = []
  for (const t of texts) {
    const set = new Set(words(t))
    if (!set.size) continue
    const g = gs.find(x => jaccard(x.set, set) >= SAME)
    if (g) g.n++
    else gs.push({ set, n: 1, example: t })
  }
  return gs
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map(g => ({ n: g.n, words: [...g.set].slice(0, 8), example: redact(g.example).replace(/\s+/g, ' ').slice(0, 160) }))
}

// the project's folders (its own and its workspaces', archived too) from state.json, then their transcripts
type State = { projects: { id: string; name?: string; path: string }[]; workspaces: { project: string; path: string }[] }
export function transcripts(ref: string, days: number, now = Date.now()) {
  const st = readJson<State>(join(dataDir(), 'state.json'))
  const p = st?.projects.find(x => x.id === ref || x.name === ref || x.path === ref)
  if (!p) throw new Error(`no project ${ref} in ${join(dataDir(), 'state.json')}`)
  const real = (x: string) => {
    try {
      return realpathSync(x)
    } catch {
      return x
    }
  }
  const paths = new Set([p.path, ...st!.workspaces.filter(w => w.project === p.id).map(w => w.path)].flatMap(x => [x, real(x)])) // as Laki keeps it and as the agent's cwd says (/private/var…)
  const since = now - days * 864e5
  const files: { agent: string; file: string }[] = []
  const ls = (d: string) => (existsSync(d) ? readdirSync(d, { recursive: true }).map(String) : [])
  const cd = join(homeDir('claude'), 'projects')
  for (const path of paths) {
    const d = join(cd, path.replace(/[^A-Za-z0-9]/g, '-'))
    for (const f of ls(d)) if (f.endsWith('.jsonl') && !f.includes('/')) files.push({ agent: 'claude', file: join(d, f) })
  }
  const sd = join(homeDir('codex'), 'sessions')
  for (const f of ls(sd).filter(f => f.endsWith('.jsonl'))) {
    try {
      const fd = openSync(join(sd, f), 'r')
      const b = Buffer.alloc(64 * 1024)
      const n = readSync(fd, b, 0, b.length, 0)
      closeSync(fd)
      const head = JSON.parse(b.toString('utf8', 0, n).split('\n')[0]) // its first line: the session's folder (a session can be MBs)
      if (paths.has(head?.payload?.cwd)) files.push({ agent: 'codex', file: join(sd, f) })
    } catch {} // not a session's first line: not one
  }
  return files.filter(x => (statSync(x.file, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= since)
}

export function friction(ref: string, days = 30) {
  const files = transcripts(ref, days)
  const texts = files.flatMap(x => corrections(chatOf(x.agent, readFileSync(x.file, 'utf8'))))
  return { chats: files.length, corrections: texts.length, groups: groups(texts) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2)
  const ref = a.find(x => !x.startsWith('--') && a[a.indexOf(x) - 1] !== '--days')
  if (!ref) throw new Error('usage: npm run friction -- <project id, name or path> [--days 30] [--json]')
  const days = a.includes('--days') ? Number(a[a.indexOf('--days') + 1]) || 30 : 30
  const r = friction(ref, days)
  if (a.includes('--json')) console.log(JSON.stringify(r, null, 2))
  else {
    console.log(`${r.corrections} corrections in ${r.chats} chats, the last ${days} days`)
    for (const g of r.groups) console.log(`${String(g.n).padStart(4)}  ${g.words.join(' ')}\n      "${g.example}"`)
  }
}
