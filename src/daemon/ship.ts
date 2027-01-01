// Ship (the Ship sheet, laki ship, a workflow's ship block): its draft, the secret check, the commit, push and PR in a
// ship tab, and the gitlinks a sandboxed agent may have swapped in. Moved out of core.ts as it was (test/docs.test.ts
// CORE_MAX). In core's cycle (it imports core, pr.ts and files.ts): nothing here reads another module's binding as it
// loads (test/load-order.test.ts).
import { shipStepsOf } from '../shared/shipSteps.ts'
import { shipBegan, shipEnded, shipPr } from './shipSteps.ts'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { CODEOWNERS_AT, codeowners, ownersOf } from '../shared/codeowners.ts'
import { LOCKFILE } from '../shared/overlap.ts'
import { fillTemplate as fillPrTemplate, MR_TEMPLATES, PR_TEMPLATES, TEMPLATE_MAX, issueOfRemote, msgParts, TRAILER, TRAILERS_MAX, withCloses, withTrailers } from '../shared/prTemplate.ts'
import { tabAgent } from '../shared/install.ts'
import { PROOF_HEAD, proofMd } from '../shared/proof.ts'
import { placeholder, reservedHost, testFile } from '../shared/fixture.ts'
import { AGENT_NAMES, fillTemplate, type GateHeld, type PR, type SecretFound, type Tab, type Workspace } from '../shared/types.ts'
import { HIDDEN_RISK, risksOf, WALK_HEAD, walkFresh, walkMd, walkWithout } from '../shared/walk.ts'
import { findWeakenedTests, type Weakened } from '../shared/shipTests.ts'
import { reviewSteps } from './ai.ts'
import * as cs from './codespace.ts'
import { hookChanges, RUNNER_SPECS, SHIP_HOOKS } from './gitFence.ts'
import { writeAtomic } from '../shared/conn.ts'
import { type At, agentCaller, callerAgent, causeEv, causeRun, changed, checks, exec, findProject, findWs, type GateOpts, gated, ghSays, git, gitGuard, hasRef, noNested, presets, projectConfig, proofs, prs, q, replaceTab, save, sessions, state, wsLog, wsPeek, wsVars } from './core.ts'
import { baseRef, gAt, gStdin, inside, treeOf, treeSkipped, turnIndex } from './files.ts'
import * as gitlab from './gitlab.ts'
import { ghLogin, opConflicts, opOf, pushedMaybe, repoOf, scanOps, scanPRs } from './pr.ts'
import { findSecrets, redact } from './share.ts'
import { stackBase } from './stack.ts'
import { ticketOf } from './tickets.ts'
import { widgetEvent } from './widgets.ts'
import { clipHash } from '../shared/osc52.ts'

// ls-tree's or ls-files -s's lines (both: the mode first, the path after a tab): the gitlinks' paths
const gitlinks = async (at: At, ...args: string[]) => (await git(at, ...args)).split('\0').filter(l => l.startsWith('160000 ')).map(l => l.slice(l.indexOf('\t') + 1))
// the gitlinks in Ship's tree (links) that aren't both in the merge base with ws.base (no merge base: none is) and in your
// own checkout's index: a repo an agent made, whose config runs a program as you, outside the sandbox, in any git that
// goes in. By path, so a real submodule moved to a new commit still ships. The index because a sandboxed agent writes refs
// (a branch moved onto a commit with its link) but never that file. A submodule new on the base waits until your checkout
// has it
async function nestedRepos(ws: Workspace, links: string[]) {
  if (!links.length) return []
  const base = await git(ws, 'merge-base', await baseRef(ws), 'HEAD').catch(() => '')
  const inBase = new Set(base ? await gitlinks(ws, 'ls-tree', '-r', '-z', base) : [])
  const yours = new Set(await gitlinks(findProject(ws.project), 'ls-files', '-s', '-z'))
  return links.filter(l => !inBase.has(l) || !yours.has(l))
}
// and of the real ones, checked out, those whose .git isn't git's own for it: a file naming a folder under the worktree's
// git dir's modules/ (git submodule update's). A folder, or a file naming another place, is a repo put there instead
// (rm -rf lib && git init lib): the path is in both trees, its config anyone's. ponytail: a sandboxed claude can write
// the real one's config too (modules/ is in the folder its --add-dir gets): Ship's own git and gh's and glab's stay out
// of every submodule (below), your push.recurseSubmodules=on-demand doesn't
const SWAPPED = [
  'own=$(cd "$(git rev-parse --git-dir)" && pwd -P)',
  'for p; do',
  '  [ -e "./$p/.git" ] || continue', // never checked out
  `  d=; [ -f "./$p/.git" ] && gd=$(sed -n 's/^gitdir: //p' "./$p/.git") && [ -n "$gd" ] && d=$(cd "./$p" && cd "$gd" 2>/dev/null && pwd -P)`,
  '  case $d in "$own"/modules/?*) ;; *) printf "%s\\n" "$p" ;; esac',
  'done',
].join('\n')
const swapped = async (ws: Workspace, links: string[]) => (links.length ? (await exec(ws, 'sh', ['-c', SWAPPED, 'sh', ...links])).stdout.split('\n').filter(Boolean) : [])

// U5: the Ship sheet's, all optional (laki ship's flags; none: as before, every change, gh pr create --fill). files: the
// changed paths to commit (treeOf's, the others stay uncommitted); mode: stop after the commit or the push; title and
// body: the PR's (else gh's --fill); base: the PR's base branch; reviewers: GitHub logins or org/team names
export type ShipOpts = GateOpts & { files?: string[]; hunks?: Record<string, (number | string)[]> /* U5: of a picked file, only these hunks (Ship's per-hunk boxes); U15: each by its fingerprint (shared/osc52.ts clipHash of its text), an index still taken */; title?: string; body?: string; draft?: boolean; base?: string; reviewers?: string[]; mode?: 'commit' | 'push' | 'pr'; allowSecrets?: true | string[]; allowHooks?: true | 'skip'; proof?: boolean; walk?: boolean; close?: boolean } // walk: the Review tab's kept Walk through as a reading order in the PR's body (walkOf), only when true; proof: the last Done check's facts in the PR's body (proofOf): unset when current, true a stale one's note too, false none
const NAME_OK = /^[A-Za-z0-9][\w.-]*(\/[A-Za-z0-9][\w.-]*)?$/
// what treeOf's tree changes against HEAD, each path once (no renames: a rename is its old path gone and its new one)
async function changedIn(ws: Workspace, tree: string) {
  const ns = (await git(ws, 'diff-tree', '-r', '-z', '--no-renames', '--name-status', 'HEAD', tree)).split('\0')
  const num = (await git(ws, 'diff-tree', '-r', '-z', '--no-renames', '--numstat', 'HEAD', tree)).split('\0')
  const out = new Map<string, { path: string; status: string; add: number; del: number }>()
  for (let i = 0; i + 1 < ns.length; i += 2) if (ns[i]) out.set(ns[i + 1], { path: ns[i + 1], status: ns[i].trim()[0], add: 0, del: 0 })
  for (const l of num) {
    const [add, del, ...p] = l.trim().split('\t')
    const f = out.get(p.join('\t'))
    if (f) (f.add = Number(add) || 0), (f.del = Number(del) || 0)
  }
  return [...out.values()]
}
// a long list of paths in parts, each well under the OS's argument limit (ARG_MAX: 1 MB on macOS, an argument 128 KB on
// Linux; the environment counts too): CHUNK paths or CHUNK_BYTES of them, whichever comes first; their outputs joined
export const CHUNK = 500
const CHUNK_BYTES = 100_000
export function chunked<T>(xs: T[], size: (x: T) => number = x => String(x).length + 1): T[][] {
  const out: T[][] = []
  let part: T[] = []
  let bytes = 0
  for (const x of xs) {
    const n = size(x)
    if (part.length && (part.length >= CHUNK || bytes + n > CHUNK_BYTES)) out.push(part), (part = []), (bytes = 0)
    part.push(x)
    bytes += n
  }
  if (part.length) out.push(part)
  return out
}
const inChunks = async <T>(xs: T[], f: (part: T[]) => Promise<string>) => {
  let out = ''
  for (const part of chunked(xs, x => (typeof x === 'string' ? x : JSON.stringify(x)).length + 16)) out += await f(part)
  return out
}
// git on Laki's index with what it reads on its stdin (this Mac's: a host's goes through gAt's ssh)
const gIn = (ws: Workspace, idx: string, args: string[], input: string) =>
  new Promise<string>((ok, no) => {
    const p = execFile('git', ['-c', 'core.quotePath=false', '--literal-pathspecs', ...noNested(ws, args)], { cwd: ws.path, env: { ...process.env, GIT_INDEX_FILE: idx }, maxBuffer: 256 << 20 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: err })) : ok(out)))
    p.stdin?.on('error', () => {}) // git gone before it read it all (EPIPE): its exit says why, above; unheard, it would be the daemon's uncaught error
    p.stdin?.end(input)
  })
// files: a tree of HEAD with only those paths taken from tree (each checked inside the workspace, and changed); hunks:
// of a file changed in place, only those hunks of its diff (U5), put on HEAD's in the pick index by git apply --cached
async function treePick(ws: Workspace, tree: string, files: string[], hunks: Record<string, (number | string)[]> = {}) {
  if (!files.length) return (await git(ws, 'rev-parse', 'HEAD^{tree}')).trim() // none: HEAD's (ls-tree with no path lists all)
  const all = new Map((await changedIn(ws, tree)).map(f => [f.path, f.status]))
  for (const f of files) {
    inside(ws, f)
    if (!all.has(f)) throw new Error(`${f}: not one of the workspace's uncommitted changes`)
  }
  if (typeof hunks !== 'object' || hunks === null || Array.isArray(hunks)) throw new Error('hunks: { path: [hunk fingerprints or indexes] }')
  const part = Object.entries(hunks)
  if (part.length && ws.host) throw new Error("hunks: an SSH host's files ship whole") // ponytail: gIn is this Mac's; a host's would pipe the patch over ssh
  for (const [f, hs] of part) {
    if (!files.includes(f)) throw new Error(`${f}: hunks of a file that isn't picked`)
    if (all.get(f) !== 'M') throw new Error(`${f}: a new or deleted file ships whole`)
    if (!Array.isArray(hs) || !hs.length || !hs.every(i => (typeof i === 'number' && Number.isInteger(i) && i >= 0) || (typeof i === 'string' && /^\d+:[0-9a-z]+$/.test(i)))) throw new Error(`${f}: which hunks? Pick one, or leave the file out`)
  }
  const whole = part.length ? files.filter(f => !Object.hasOwn(hunks, f)) : files
  const idx = await turnIndex(ws, 'pick')
  await gAt(ws, idx, ['read-tree', 'HEAD'])
  // thousands of paths: never one argument list past the OS's limit (E2BIG). ls-tree in chunks; this Mac's update-index
  // reads them on its stdin (--index-info), a host's takes them in chunks of argv (its ssh line has the same limit)
  const kept = (await inChunks(whole, part => git(ws, 'ls-tree', '-r', '-z', tree, '--', ...part))).split('\0').filter(Boolean)
  const there = new Set<string>()
  const picked = kept.map(l => (m => (there.add(m[4]), { mode: m[1], sha: m[3], path: m[4] }))(/^(\d+) (\w+) (\w+)\t(.*)$/s.exec(l)!))
  if (picked.length && !ws.host) await gIn(ws, idx, ['update-index', '-z', '--index-info'], picked.map(x => `${x.mode} ${x.sha}\t${x.path}\0`).join(''))
  else if (picked.length) await inChunks(picked, part => gAt(ws, idx, ['update-index', '--add', ...part.flatMap(x => ['--cacheinfo', `${x.mode},${x.sha},${x.path}`])]))
  const gone = whole.filter(f => !there.has(f))
  if (gone.length) await inChunks(gone, part => gAt(ws, idx, ['update-index', '--force-remove', '--', ...part]))
  for (const [f, hs] of part) await gIn(ws, idx, ['apply', '--cached', '--whitespace=nowarn', '-'], await hunkPatch(ws, tree, f, hs)) // as the diff shows it, whatever apply.whitespace says
  return (await gAt(ws, idx, ['write-tree'])).trim()
}
// U5: a file's diff from HEAD to tree (git diff's, as Ship's sheet shows it: the same hunks) with only the hunks keep
// names; each kept one's new start moved by what the dropped ones before it added or took out. U15: keep's by each
// hunk's fingerprint (its @@ line and body hashed, as the sheet read them): an edit to the file since that changed or
// moved a picked one (its line numbers too) matches none, refused, never another hunk shipped in its place
export async function hunkPatch(ws: Workspace, tree: string, path: string, keep: (number | string)[]) {
  const text = (await exec(ws, 'git', ['diff', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', 'HEAD', tree, '--', `:(literal)${path}`])).stdout
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const at = lines.findIndex(l => l.startsWith('@@'))
  if (at < 0) throw new Error(`${path}: no hunks to pick (binary, or only its mode): ship it whole`)
  const hunks: string[][] = []
  for (const l of lines.slice(at)) l.startsWith('@@') ? hunks.push([l]) : hunks.at(-1)!.push(l)
  const keys = hunks.map(h => clipHash(h.join('\n')))
  const at2 = keep.map(k => (typeof k === 'string' ? keys.indexOf(k) : k))
  if (at2.some(i => i < 0 || i >= hunks.length)) throw new Error(`${path} changed since Ship read it: open Ship again`)
  const out = lines.slice(0, at)
  let shift = 0
  hunks.forEach((h, i) => {
    const m = /^@@ -(\d+)(,\d+)? \+(\d+)(,\d+)? @@(.*)$/.exec(h[0])
    if (!m) throw new Error(`${path}: a hunk git didn't write`)
    const grew = Number(m[4]?.slice(1) ?? 1) - Number(m[2]?.slice(1) ?? 1)
    if (!at2.includes(i)) return void (shift -= grew)
    out.push(`@@ -${m[1]}${m[2] ?? ''} +${Number(m[3]) + shift}${m[4] ?? ''} @@${m[5]}`, ...h.slice(1))
  })
  return out.join('\n') + '\n'
}

// the repo's PR template (GitLab's MR one), the first of PR_TEMPLATES there is in the worktree: a regular file inside it
// (never through a link out of it), its first 20 KB. On an SSH host: a file that isn't a link
async function prTemplate(ws: Workspace, lab: boolean): Promise<string | undefined> {
  for (const rel of lab ? MR_TEMPLATES : PR_TEMPLATES) {
    if (ws.host) {
      const out = (await exec(ws, 'sh', ['-c', '[ -f "$1" ] && [ ! -L "$1" ] && head -c "$2" -- "$1"', 'sh', rel, String(TEMPLATE_MAX)]).catch(() => ({ stdout: '' }))).stdout
      if (out.trim()) return out
      continue
    }
    try {
      const abs = inside(ws, rel)
      if (!statSync(abs).isFile()) continue
      const fd = openSync(abs, 'r')
      try {
        const buf = Buffer.alloc(TEMPLATE_MAX)
        return buf.subarray(0, readSync(fd, buf, 0, TEMPLATE_MAX, 0)).toString('utf8')
      } finally {
        closeSync(fd)
      }
    } catch {} // not there, a link out, a folder
  }
}
export const shipTemplate = async (ws: Workspace) => prTemplate(ws, (await gitlab.forgeOf(ws)) === 'gitlab') // ai.ts shipDraftAi's
// Ship's words to start from (no model asked), from the branch alone: never the chat's (U375: a compacted session's recap
// was a public PR's title). The title: the workspace's name, else its one commit's subject, else how many there are; the
// body: the commits' subjects (and that of the one Ship makes now) and the diff's size up to tree, what isn't committed
// yet too, put into the repo's PR template when it has one. pr: the PR's title, KEY: title when the
// workspace has a linked ticket (tickets.ts) whose key neither the title nor the branch says, unless the project's
// ticketTitle is false (Linear and Jira link the PR by it); title stays plain, the commit's (subjects get linted)
const SUBJECTS = 20
async function shipWords(ws: Workspace, tree = 'HEAD', making = '') {
  const base = await baseRef(ws)
  const subjects = (await git(ws, 'log', '--reverse', '--format=%s', `${base}..HEAD`).catch(() => '')).split('\n').map(l => l.trim()).filter(Boolean)
  if (making && tree !== (await git(ws, 'rev-parse', 'HEAD^{tree}').catch(() => '')).trim()) subjects.push(making)
  const title = ws.name ?? (subjects.length === 1 ? subjects[0] : `${subjects.length ? `${subjects.length} commits` : 'Changes'} on ${ws.branch ?? ws.id}`)
  const from = (await git(ws, 'merge-base', base, 'HEAD').catch(() => '')).trim() || 'HEAD'
  const rows = (await git(ws, 'diff-tree', '-r', '--numstat', from, tree).catch(() => '')).split('\n').filter(Boolean).map(l => l.split('\t'))
  const sum = (at: 0 | 1) => rows.reduce((n, r) => n + (Number(r[at]) || 0), 0)
  const list = [...subjects.slice(0, SUBJECTS).map(l => `- ${l}`), ...(subjects.length > SUBJECTS ? [`- …and ${subjects.length - SUBJECTS} more`] : [])].join('\n')
  const said = [list, rows.length && `${rows.length} file${rows.length === 1 ? '' : 's'}, +${sum(0)}, -${sum(1)}`].filter(Boolean).join('\n\n')
  const template = await prTemplate(ws, (await gitlab.forgeOf(ws)) === 'gitlab')
  const body = template ? fillPrTemplate(template, said) : said && `## Changes\n\n${said}`
  const key = ticketOf(ws.id)?.key
  const has = key && new RegExp(`(^|[^a-z0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i') // the key whole: ENG-41 isn't in eng-412-fix
  const keyed = !!has && findProject(ws.project).config?.ticketTitle !== false && ![title, ws.branch ?? ''].some(s => has.test(s))
  return { title, pr: keyed ? `${key}: ${title}` : title, body, template: !!template }
}

// the workspace's issue (laki new --issue) when it's one of the repo its PR goes to (the gh-resolved remote you picked,
// else origin; GitHub's or GitLab's): its PR closes it when merged (prTemplate.ts withCloses). Another repo's: none, as
// GitHub wants owner/repo#n there, yours to write. Both the remote's URL as git reads it (insteadOf) and as set
async function closesOf(ws: Workspace) {
  if (!ws.issue) return
  const picked = /^remote\.(.+)\.gh-resolved /m.exec(await git(ws, 'config', '--get-regexp', '^remote\\..*\\.gh-resolved$').catch(() => ''))?.[1] ?? 'origin'
  const urls = await Promise.all([git(ws, 'remote', 'get-url', picked).catch(() => ''), git(ws, 'config', '--get', `remote.${picked}.url`).catch(() => '')])
  return issueOfRemote(ws.issue.url, urls) ? { number: ws.issue.number, title: ws.issue.title } : undefined
}

// the commit's trailers (prTemplate.ts withTrailers): the project's Commit trailers, else a trusted .laki.json's (its
// odd lines left out), each value's {{…}} filled as an action's are ({{agent}}: the workspace's agent's name, Claude
// Code…); one that fills to more than a line, or keeps a {{…}} with no value, out. They reach git inside $LAKI_MSG, never a shell line
export function trailersOf(ws: Workspace) {
  const own = findProject(ws.project).config?.trailers
  const lines = own ?? (l => (Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string').map(x => x.trim()).filter(x => TRAILER.test(x)).slice(0, TRAILERS_MAX) : []))(projectConfig(ws).trailers)
  if (!lines.length) return []
  const tab = state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent')
  const ag = tab && tabAgent(tab, presets())
  const vars = { ...wsVars(ws, tab), agent: ag ? AGENT_NAMES[ag] : undefined }
  return lines.map(l => fillTemplate(l, vars)).filter(l => TRAILER.test(l) && !/\{\{[^}]*\}\}/.test(l)) // a variable with no value here ({{agent}}: no agent tab; {{pr}}: none yet): the line out
}

// Ship's secret check: findSecrets over the lines a push would publish: each commit of the branch that neither its base
// nor origin's copy of it has (that one's out already), oldest first (one added, then taken out, is still in its
// history; a merge's own lines aren't read: ponytail, a remerge diff if that's needed), then what it would commit (head
// to its tree); file by file; not a deleted file, a lockfile (verify.ts' PROOF_FACTS) or a binary one. A text file over 1 MB
// isn't read: named in unscanned instead. S92: a value that is none (shared/fixture.ts placeholder) isn't one, nor in a
// test file a reserved host's password or what origin's base has in its tests; test: the rest there. ok: the hashes not to
// count (ws.secretOk's and the ones allowed this time). Its words in the log and the result are masked; a commit's
// finding names it (commit: its short hash). Nothing to scan costs a git call or two per range
const SECRET_FILE_MAX = 1 << 20
const SECRET_COMMITS = 200
export async function shipSecrets(ws: Workspace, tree: string, ok: Set<string> = new Set(ws.secretOk), head = 'HEAD'): Promise<{ found: SecretFound[]; unscanned: string[] }> {
  const out = `refs/remotes/origin/${ws.branch}`
  const not = [ws.base, ...((await hasRef(ws, out)) ? [out] : [])]
  // each with its parent (none: a root commit's, against the empty tree); a failure stops the check, never skips it
  const listed = (await git(ws, 'rev-list', '--no-merges', '--parents', `--max-count=${SECRET_COMMITS + 1}`, head, '--not', ...not)).split('\n').filter(Boolean).map(l => l.split(' '))
  const commits = listed.slice(0, SECRET_COMMITS).reverse()
  const found: SecretFound[] = []
  const unscanned = new Set<string>()
  // ponytail: the newest 200 only; older ones named, not read (a branch that far from its base is rare)
  if (listed.length > SECRET_COMMITS) unscanned.add(`the commits before ${commits[0][0].slice(0, 7)}`)
  const seen = new Set<string>()
  for (const [from, to, commit] of [...commits.map(([c, p]) => [p ?? '', c, c.slice(0, 7)]), [head, tree, '']]) {
    const r = await secretsIn(ws, from || (await git(ws, 'hash-object', '-t', 'tree', '/dev/null')).trim(), to, ok) // a root commit's: the empty tree (sha1's or sha256's)
    for (const f of r.unscanned) unscanned.add(f)
    for (const f of r.found) if (!seen.has(`${f.file}\0${f.hash}`)) seen.add(`${f.file}\0${f.hash}`), found.push({ ...f, ...(commit && { commit }) })
  }
  return { found, unscanned: [...unscanned] }
}
async function secretsIn(ws: Workspace, from: string, to: string, ok: Set<string>): Promise<{ found: SecretFound[]; unscanned: string[] }> {
  const ns = (await git(ws, 'diff-tree', '-r', '-z', '--no-renames', '--name-status', from, to)).split('\0')
  const paths: string[] = []
  for (let i = 0; i + 1 < ns.length; i += 2) if (ns[i] && ns[i][0] !== 'D' && !LOCKFILE.test(ns[i + 1])) paths.push(ns[i + 1])
  if (!paths.length) return { found: [], unscanned: [] }
  // in chunks (chunked): thousands of paths never make one argument list past the OS's limit
  const sized = (await inChunks(paths, part => git(ws, '--literal-pathspecs', 'ls-tree', '-l', '-z', to, '--', ...part))).split('\0').flatMap(l => (m => (m && m[1] === 'blob' ? [{ path: m[3], big: Number(m[2]) > SECRET_FILE_MAX }] : []))(/^\d+ (\w+) \w+ +(\d+|-)\t(.*)$/s.exec(l)))
  const small = sized.filter(f => !f.big).map(f => f.path)
  const big = sized.filter(f => f.big).map(f => f.path)
  // a big one that's text (numstat counts its lines; a binary one's are -): said, not read
  const unscanned = big.length ? (await inChunks(big, part => git(ws, '--literal-pathspecs', '-c', 'core.quotePath=false', 'diff-tree', '-r', '-z', '--numstat', '--no-renames', from, to, '--', ...part))).split('\0').flatMap(l => (m => (m && m[1] !== '-' ? [m[2]] : []))(/^(\d+|-)\t(?:\d+|-)\t(.*)$/s.exec(l))) : []
  if (!small.length) return { found: [], unscanned }
  const text = await inChunks(small, part => git(ws, '--literal-pathspecs', '-c', 'core.quotePath=false', 'diff-tree', '-r', '-p', '-U0', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', from, to, '--', ...part)) // each file's diff whole in one part
  const found: SecretFound[] = []
  const raw = new Map<string, string>() // a test file's findings' values by hash: here only, never in what's returned
  let file = '', lines: string[] = [], at: number[] = [], next = 0, hunk = false
  const flush = () => {
    // S10: a Not a secret holds for its file only; the same value said so elsewhere (or before S10, a hash of the value
    // alone: its first half) still stops it, said where
    if (file && lines.length)
      for (const f of findSecrets(lines.join('\n'), ws.id, file, m => {
        if (placeholder(m.rest, m.code) || (testFile(file) && m.kind === 'password in a URL' && reservedHost(m.rest))) return true
        if (testFile(file)) raw.set(m.hash, m.value)
        return false
      }))
        if (!ok.has(f.hash)) found.push({ file, ...f, ...(testFile(file) && { test: true as const }), line: at[f.line - 1], ...((v => [...ok].some(h => h.startsWith(v)) && { note: `previously marked not a secret in ${(w => (w && w !== file ? w : 'this workspace'))(ws.secretAt?.[v])}` })(f.hash.slice(0, 16))) })
    lines = []
    at = []
  }
  const unq = (p: string) => { try { return p.startsWith('"') ? JSON.parse(p) : p } catch { return p } } // quotePath off: only a tab, a newline, a quote or a backslash quotes it
  for (const l of text.split('\n')) {
    if (l.startsWith('diff --git ')) (flush(), (file = ''), (hunk = false))
    else if (!hunk && l.startsWith('+++ ')) file = (p => (p === '/dev/null' ? '' : p.replace(/^b\//, '')))(unq(l.slice(4)))
    else if (l.startsWith('@@')) (hunk = true), (next = Number(/\+(\d+)/.exec(l)?.[1] ?? 0))
    else if (hunk && file && l[0] === '+') (lines.push(l.slice(1)), at.push(next++))
  }
  flush()
  const there = await inTestsOut(ws, found.flatMap(f => (f.test && raw.get(f.hash)) || []))
  return { found: found.filter(f => !(f.test && there.has(raw.get(f.hash)!))), unscanned }
}
// S92: which of these values the test files of origin's base have already: out since long, so nothing new in a test file
// here (elsewhere it still stops the ship). On git's stdin, never in its arguments; a git that fails: none of them
async function inTestsOut(ws: Workspace, values: string[]): Promise<Set<string>> {
  const base = ws.base.startsWith('origin/') ? ws.base : `origin/${ws.base}`
  const lines = [...new Set(values.flatMap(v => v.split('\n')))].filter(Boolean)
  if (!lines.length || !(await hasRef(ws, `refs/remotes/${base}`))) return new Set()
  const out = await gStdin(ws, ['grep', '-I', '-z', '-o', '--no-line-number', '--no-column', '--no-color', '-F', '-f', '-', `refs/remotes/${base}`], `${lines.join('\n')}\n`).catch(() => '')
  const has = new Set(out.split('\n').flatMap(l => (([path, hit]) => (hit !== undefined && testFile(path.slice(path.indexOf(':') + 1)) ? [hit] : []))(l.split('\0'))))
  return new Set(values.filter(v => v.split('\n').every(l => !l || has.has(l))))
}

// the last Done check as a PR's section (shared/proof.ts proofMd), masked, with its second opinion's verdict when that
// check was the proof's; stale (it checked another tree than this one): its note only when stale is asked for, else none
// R194: a check's tree leaves out untracked files too big for a snapshot, Ship's has them: those alone, at the size they
// were then, don't make it stale
async function staleProof(ws: Workspace, tree: string) {
  const was = proofs.get(ws.id)?.tree
  if (!was || was === tree) return false
  const big = new Set(treeSkipped(ws, was).filter(f => statSync(join(ws.path, f.path), { throwIfNoEntry: false })?.size === f.bytes).map(f => f.path))
  return !big.size || (await git(ws, 'diff', '--name-only', '--no-renames', '-z', was, tree).then(o => o.split('\0').some(f => f && !big.has(f)), () => true))
}
async function proofOf(ws: Workspace, tree: string, stale: boolean) {
  const p = proofs.get(ws.id)
  const c = checks.get(ws.id)
  const old = await staleProof(ws, tree)
  if (!p || (old && !stale)) return ''
  return proofMd(p, { stale: old, mask: redact, review: c?.at === p.turn ? c.review : undefined })
}

// the Review tab's kept Walk through (ai.ts reviewSteps' kept: never a model call) as a PR's reading order, masked:
// only one of this diff (kept by its hash) that still covers it (walkFresh); none, '' (Laki AI never used too). left:
// the changed files the ship leaves uncommitted (not in its PR), out of the steps
const walkOf = async (ws: Workspace, left: string[] = []) => (w => (walkFresh(w) ? walkMd(walkWithout(w, left), redact) : ''))(await reviewSteps({ ws: ws.id, kept: true }).catch(() => null))

// CODEOWNERS' owners (codeowners.ts) of a PR's paths: its commits the base hasn't and what it would commit, by the first of
// CODEOWNERS_AT as the base has it (GitHub's: the PR's own copy counts for nothing, so an agent's edit to it names no
// one), without you (gh's login): GitHub logins and org/team names, as gh's --reviewer takes them.
// GitLab's: none (its CODEOWNERS has sections and groups, and glab's --reviewer takes users only)
async function ownersFor(ws: Workspace, files: string[]) {
  if ((await gitlab.forgeOf(ws)) === 'gitlab') return []
  let text = ''
  for (const f of CODEOWNERS_AT) if ((text = await git(ws, 'show', `${ws.base}:${f}`).catch(() => ''))) break
  if (!text) return []
  const committed = (await git(ws, 'diff', '--name-only', '-z', `${await baseRef(ws)}...HEAD`).catch(() => '')).split('\0').filter(Boolean)
  const me = (await ghLogin(ws).catch(() => '')).toLowerCase()
  return ownersOf(codeowners(text.slice(0, 100_000)), [...new Set([...committed, ...files])]).filter(o => o.toLowerCase() !== me)
}

// U5: the Ship sheet's start: what ship would commit (each uncommitted file, +/−), the commits already on the branch,
// and shipWords' title and body
export async function shipDraft(ref: string) {
  const ws = findWs(ref)
  if (ws.kind !== 'worktree') throw new Error('ship works on worktree workspaces')
  void scanOps() // R122: a merge paused since the last scan: the sheet's strip in Ship's place (the view's gitOp)
  const tree = await treeOf(ws, true)
  const files = await changedIn(ws, tree)
  const ahead = Number((await git(ws, 'rev-list', '--count', `${await baseRef(ws)}..HEAD`).catch(() => '0')).trim()) || 0
  const { title, pr, body } = await shipWords(ws, tree)
  const { found: secrets, unscanned, failed } = await shipSecrets(ws, tree).then(r => ({ ...r, failed: false }), () => ({ found: [], unscanned: [] as string[], failed: true })) // failed: the sheet says it couldn't check (Ship stops on it)
  const checked = await proofOf(ws, tree, true) // the sheet's Add what Laki checked: on when it's current
  const proof = checked ? ((await staleProof(ws, tree)) ? 'stale' : 'yes') : undefined
  const walk = await walkOf(ws) // the sheet's Add reading order (off unless you tick it)
  const owners = await ownersFor(ws, files.map(f => f.path)).catch(() => []) // the sheet's Reviewers to start: yours to take out
  const grown = await grownOf(ws) // the sheet's Update description: the diff outgrew the PR's
  const closes = await closesOf(ws).catch(() => undefined) // the sheet's Close #n when merged, on
  const trailers = trailersOf(ws) // the sheet's + line under the message: what ship adds to it
  const hooks = await hooksOf(ws, tree).catch(() => [] as string[]) // S8: the sheet's warning, and its Run them
  const weakened = await weakenedIn(ws, tree).catch(() => [] as Weakened[]) // U3: the sheet's warning, never a stop
  const hidden = await hiddenFiles(ws, tree).catch(() => [] as string[]) // S46: as weakened
  return { ...(hooks.length && { hooks }), ...(hidden.length && { hidden }), ...(weakened.length && { weakened }), title: pr, message: title, body, files, ahead, base: stackBase(ws) || ws.base.replace(/^origin\//, ''), ...(stackBase(ws) && { stacked: true as const }), branch: ws.branch, secrets, ...(unscanned.length && { unscanned }), ...(failed && { secretsFailed: true }), ...(proof && { proof, checked }), ...(walk && { walk }), ...(owners.length && { owners }), ...(grown && { grown }), ...(closes && { closes }), ...(trailers.length && { trailers }) }
}

// U3: tests the branch weakened (shared/shipTests.ts) from where it left its base (or from, a tree) to tree: one diff of
// its test files, deletes without their text, a moved one as moved (-M: never a deleted one)
const TEST_SPECS = ['**/*.test.*', '**/*.spec.*', '**/*_test.go', '**/test_*.py', '**/*_test.py', '**/__tests__/**', '**/__test__/**', '**/*_spec.rb'].map(g => `:(glob)${g}`)
export async function weakenedIn(ws: Workspace, tree: string, from?: string) {
  const base = from || (await git(ws, 'merge-base', await baseRef(ws), 'HEAD').catch(() => '')).trim() || ws.base
  return findWeakenedTests(await git(ws, '-c', 'core.quotePath=false', 'diff-tree', '-r', '-p', '-U0', '-D', '-M', '--no-color', '--no-ext-diff', '--no-textconv', base, tree, '--', ...TEST_SPECS))
}

// S46: the branch's files with characters you wouldn't see in a line it adds (walk.ts), each once
const hiddenFiles = async (ws: Workspace, tree: string) => {
  const base = (await git(ws, 'merge-base', await baseRef(ws), 'HEAD').catch(() => '')).trim() || ws.base
  const d = await git(ws, '-c', 'core.quotePath=false', 'diff-tree', '-r', '-p', '-U0', '-D', '-M', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', base, tree)
  return [...risksOf(d)].flatMap(([f, why]) => (why.includes(HIDDEN_RISK) ? [f] : [])).slice(0, 20)
}

// S8: the branch's hook files Ship's git would run as you (gitFence.ts hookChanges)
export const hooksOf = (ws: Workspace, tree: string) => hookChanges(ws, tree, (...a) => git(ws, ...a), findProject(ws.project).path)
// S22: the hooks Ship's git runs (core.hooksPath's folder, else git's own), copied as they are now into a 0700 folder of
// Laki's (dest, in turns/: out of every sandbox) that its git then runs them from (core.hooksPath), so an agent still
// running can't swap one after the check. Each file there that's in the worktree is checked against the tree checked
// (its blob), or, one git ignores (husky's .husky/_), against the project's checkout as hookChanges does (allowed: the
// user said run the branch's). Husky 9's .husky/_ (its hooks run ../<name>): .husky copied, so they still find theirs.
// Changed since the check: throws. The folder git then runs hooks from. ponytail: a hook that runs a worktree file by
// its path (not one of its own folder's) runs that from the worktree; the runners' config is checkSums'
// a tree's files under pathspecs (magic too: ls-tree takes none), each with its blob and mode: a diff from the empty tree
async function treeFiles(ws: Workspace, tree: string, specs: string[]): Promise<[string, string, string][]> {
  const empty = (await git(ws, 'hash-object', '-t', 'tree', '/dev/null')).trim()
  const f = (await git(ws, 'diff-tree', '-r', '-z', '--no-renames', empty, tree, '--', ...specs)).split('\0')
  const out: [string, string, string][] = []
  for (let i = 0; i + 1 < f.length; i += 2) if (f[i].startsWith(':')) (m => out.push([f[i + 1], m[3], m[1]]))(f[i].split(' '))
  return out
}
const linkText = (p: string) => {
  try {
    return readlinkSync(p, { encoding: 'buffer' })
  } catch {
    return Buffer.alloc(0) // no longer a link: not the one checked
  }
}
const blobId = (buf: Buffer, id: string) => createHash(id.length === 64 ? 'sha256' : 'sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex')
export async function hooksSnap(ws: Workspace, tree: string, dest: string, allowed = false): Promise<string> {
  const at = resolve(ws.path, (await git(ws, 'rev-parse', '--git-path', 'hooks')).trim())
  const root = basename(at) === '_' && basename(dirname(at)) === '.husky' ? dirname(at) : at
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(dest, { recursive: true, mode: 0o700 })
  chmodSync(dest, 0o700)
  if (existsSync(root)) cpSync(root, dest, { recursive: true, dereference: true })
  const rel = relative(ws.path, root)
  if (rel.startsWith('..') || isAbsolute(rel)) return join(dest, relative(root, at)) // git's own folder: no agent's to write
  const blobs = new Map((await treeFiles(ws, tree, [`:(literal)${rel || '.'}`])).map(([p, id, mode]) => [p, { id, mode }]))
  const checkout = findProject(ws.project).path
  for (const f of readdirSync(dest, { recursive: true, encoding: 'utf8' })) {
    if (!statSync(join(dest, f)).isFile()) continue
    const p = rel ? join(rel, f) : f
    const b = blobs.get(p)
    // a link the tree has (copied as what it points at): its own text checked, the file it names is the worktree's
    const buf = b?.mode === '120000' ? linkText(join(ws.path, p)) : readFileSync(join(dest, f))
    const id = b?.id
    const same = () => {
      try {
        return readFileSync(join(checkout, p)).equals(buf)
      } catch {
        return false
      }
    }
    if (id ? blobId(buf, id) !== id : !allowed && !same()) throw (rmSync(dest, { recursive: true, force: true }), new Error(`not shipped: ${p} changed since Laki checked it (a hook it runs as you): ship again`))
  }
  return join(dest, relative(root, at))
}
// S22: the hook runners' config (gitFence.ts RUNNER_SPECS: lint-staged's, lefthook's, package.json…) as checked, each
// file's SHA-256 in a 0600 file (file: sha256sum's lines) the ship script checks before each hook and the push: one
// changed on disk since, it stops (a runner reads its config as it runs). None when no hook Ship runs is there
export async function runnerSums(ws: Workspace, tree: string, hooks: string, file: string): Promise<string | undefined> {
  if (!SHIP_HOOKS.some(h => (statSync(join(hooks, h), { throwIfNoEntry: false })?.mode ?? 0) & 0o111)) return undefined
  const lines: string[] = []
  for (const [p, id, mode] of await treeFiles(ws, tree, RUNNER_SPECS)) {
    let buf: Buffer
    try {
      buf = readFileSync(join(ws.path, p))
    } catch {
      buf = Buffer.alloc(0)
    }
    // a link: its text checked (the tree's blob); the sum, of what it names, as chk's sha256sum reads it
    if (blobId(mode === '120000' ? linkText(join(ws.path, p)) : buf, id) !== id) throw new Error(`not shipped: ${p} changed since Laki checked it (a hook runner's config): ship again`)
    lines.push(`${createHash('sha256').update(buf).digest('hex')}  ${p}`)
  }
  writeAtomic(file, lines.map(l => `${l}\n`).join(''), 0o600)
  return file
}
export async function ship(ref: string, message: string, o: ShipOpts = {}): Promise<Tab | { held: GateHeld[] } | { secrets: SecretFound[] } | { hooks: string[] }> {
  const ws = findWs(ref)
  if (ws.kind !== 'worktree') throw new Error('ship works on worktree workspaces')
  if (!message?.trim()) throw new Error('a commit message is needed')
  gitGuard(ws, 'shipped') // before any git of its runs
  // R122: git stopped in the middle of a merge (rebase, cherry-pick, revert): its tree would commit the conflict marks,
  // with one parent. ponytail: a host's worktree isn't looked at (opOf reads this Mac's folders)
  const op = ws.host ? undefined : opOf(ws.path)
  if (op) {
    const n = (await opConflicts(ws)).length
    throw new Error(`not shipped: a ${op.kind} is paused in ${ws.name ?? ws.id} (${n} conflicted file${n === 1 ? '' : 's'}): resolve and continue it, or abort it, then ship`)
  }
  const mode = o.mode ?? 'pr'
  if (!['commit', 'push', 'pr'].includes(mode)) throw new Error(`mode ${mode}? commit, push or pr`)
  const reviewers = (o.reviewers ?? []).map(r => String(r).trim().replace(/^@/, '')).filter(Boolean)
  for (const r of reviewers) if (!NAME_OK.test(r)) throw new Error(`reviewer ${r}? a GitHub login or org/team`)
  const files = o.files?.map(String) // []: none committed (the commits already there pushed)
  if (files && !files.length && mode === 'commit') throw new Error('no files picked to commit')
  const prBase = o.base?.trim().replace(/^origin\//, '')
  if (prBase !== undefined && (!prBase || prBase.startsWith('-') || !/^[\w./-]+$/.test(prBase))) throw new Error(`base ${prBase || '(none)'}? a branch name`)
  // nothing to commit and no commit the base hasn't: gh would open no PR (no commits between them), so said here, before
  // any gate runs
  const pk = await wsPeek(ws.id)
  if (pk.dirty) pk.dirty -= pk.hidden ?? 0 // R113: edits git was told not to look at aren't in its commit
  if (pk.dirty === 0 && pk.ahead === 0) throw new Error(`nothing to ship: no changes, and no commits that ${ws.base} doesn't have`)
  if (mode === 'commit' && pk.dirty === 0) throw new Error('nothing to commit: no uncommitted changes')
  if (files && !files.length && pk.ahead === 0) throw new Error(`nothing to ship: no files picked, and no commits that ${ws.base} doesn't have`)
  const h = await gated('ship', ws, o)
  if (h) return h
  // gh asks which repo a PR goes to when origin's network has two (a fork and its parent) and none was picked (gh repo
  // set-default, git's remote.<name>.gh-resolved): origin's, as the PR scans take it; one you picked stays yours.
  // --head always: without it gh pr create runs git status in the worktree (and would push). Picked, the branch is
  // origin's, where Ship pushed it: <its owner>:<branch>, as gh wants a fork's
  const lab = (await gitlab.forgeOf(ws)) === 'gitlab' // GitLab's: glab mr create (gitlab.ts shipMr)
  const picked = lab ? '' : (await git(ws, 'config', '--get-regexp', '^remote\\..*\\.gh-resolved$').catch(() => '')).trim()
  const origin = lab ? undefined : cs.repoOf(await git(ws, 'remote', 'get-url', 'origin').catch(() => '')) || undefined
  const repo = picked ? undefined : origin
  const R = repo ? ' -R "$LAKI_REPO"' : ''
  const head = picked && origin ? `${origin.split('/').at(-2)}:${ws.branch}` : ws.branch
  // into the workspace's base (off origin/main: main), where origin has that branch; a base that's only here: the
  // repo's default branch, as gh picks it (glab is told either way, as before)
  const base = prBase || stackBase(ws) || ws.base.replace(/^origin\//, '') // stacked: the parent's branch while its PR is open (stack.ts)
  const B = !lab && (prBase || (await hasRef(ws, `refs/remotes/origin/${base}`))) ? ' --base "$LAKI_BASE"' : ''
  // the commit it scans goes on, read before its tree: the commit is made on it or not at all (the script's update-ref)
  const parent = (await git(ws, 'rev-parse', 'HEAD')).trim()
  // git add -A here would go into a nested repo (noNested), so what treeOf stages, a host's worktree there
  const all = await treeOf(ws, true)
  const tree = files ? await treePick(ws, all, files, o.hunks) : all
  // an agent's PR: CODEOWNERS' owners of its changes asked to review, as the sheet suggests them; it may name fewer of
  // them, never anyone else (the user adds others)
  if (mode === 'pr' && !lab && agentCaller(o.from)) {
    const owners = await ownersFor(ws, (await changedIn(ws, tree)).map(f => f.path))
    if (o.reviewers === undefined) reviewers.push(...owners)
    else for (const r of reviewers) if (!owners.some(x => x.toLowerCase() === r.toLowerCase())) throw new Error(`an agent asks only the CODEOWNERS owners of its changes to review (${owners.join(', ') || 'none here'}): ${r} isn't one; the user adds others`)
  }
  // the secret check, before the commit: yours to pass (allowSecrets: true, laki ship --allow-secrets; or the hashes the
  // sheet's Not a secret named, remembered), never an agent's (main.ts agentNo)
  if (o.allowSecrets && agentCaller(o.from)) throw new Error("an agent can't ship past the secret check: it's the user's (ask them)")
  const allowed = o.allowSecrets === true ? undefined : new Set((o.allowSecrets ?? []).map(String))
  const scan = allowed ? await shipSecrets(ws, tree, new Set(ws.secretOk ?? []), parent) : { found: [], unscanned: [] }
  const secrets = scan.found.filter(f => !allowed?.has(f.hash))
  if (scan.unscanned.length) wsLog(ws, `ship: not checked for secrets (too much to read): ${scan.unscanned.slice(0, 5).join(', ')}${scan.unscanned.length > 5 ? '…' : ''}`)
  if (secrets.length) {
    wsLog(ws, `ship: stopped, ${secrets.length} possible secret${secrets.length === 1 ? '' : 's'}: ${secrets.slice(0, 5).map(f => `${f.file}:${f.line} (${f.kind})`).join(', ')}${secrets.length > 5 ? '…' : ''}`)
    return { secrets }
  }
  if (allowed?.size) {
    ws.secretOk = [...new Set([...(ws.secretOk ?? []), ...allowed])].slice(-200)
    for (const f of scan.found) if (allowed.has(f.hash)) (ws.secretAt ??= {})[f.hash.slice(0, 16)] = f.file // S10: the note's where
    ws.secretAt = ws.secretAt && Object.fromEntries(Object.entries(ws.secretAt).slice(-200))
    save()
  }
  if (o.allowSecrets === true) wsLog(ws, 'ship: secret check skipped, you said ship anyway')
  // S8: hooks the branch added or changed run only at your yes (allowHooks: the sheet's Run them, laki ship
  // --allow-hooks), never an agent's or over remote access (main.ts agentNo, remoteNo)
  if (o.allowHooks && agentCaller(o.from)) throw new Error("an agent can't let Ship run the hooks its branch changed: it's the user's (ask them)")
  const hooks = await hooksOf(ws, all) // S22: the whole worktree's, a partial ship's too: its hooks run from disk
  if (hooks.length && o.allowHooks === undefined) return wsLog(ws, `ship: stopped, the branch changed hooks Ship would run as you: ${hooks.slice(0, 5).join(', ')}${hooks.length > 5 ? '…' : ''}`), { hooks }
  if (hooks.length) wsLog(ws, `ship: you said ${o.allowHooks === 'skip' ? 'skip the hooks' : "run the branch's changed hooks"}: ${hooks.slice(0, 5).join(', ')}`)
  // the last Done check's facts after the body (the template's too; none given and no template: shipWords' body, as the
  // sheet shows it, so --fill's words go): unset, when it checked this tree; true, a stale one's note too; false, none.
  // A body that has the section already (the sheet's, edited there) gets none
  // no body given (laki ship without --body) and the repo has a PR template: shipWords' body in it; a body given wins
  const mine = mode === 'pr' && o.body === undefined ? await shipWords(ws, tree, msgParts(message.trim()).subject) : undefined
  const given = o.body ?? (mine?.template ? mine.body : undefined)
  const checked = mode === 'pr' && o.proof !== false && !given?.includes(PROOF_HEAD) ? await proofOf(ws, tree, o.proof === true) : ''
  // the reading order only when asked for (walk: true; the daemon writes it, never the caller's text), after the proof
  const walked = mode === 'pr' && o.walk === true && !given?.includes(WALK_HEAD) ? await walkOf(ws, files ? (await changedIn(ws, all)).map(f => f.path).filter(p => !files.includes(p)) : []) : ''
  // no body given (laki ship, a workflow's): Closes #n of its issue last, unless close: false (--no-close); a given one
  // (the sheet's: its tick put it there) as it is
  const closes = mode === 'pr' && o.body === undefined && o.close !== false ? await closesOf(ws).catch(() => undefined) : undefined
  const joined = checked || walked || closes ? [(given ?? mine?.body ?? '').trim(), checked, walked].filter(Boolean).join('\n\n') : given
  const body = closes && joined !== undefined ? withCloses(joined, closes.number) : joined
  const prTitle = o.title?.trim() || (body?.trim() ? msgParts(message.trim()).subject : '') // a body without a title: the commit's subject as it (--fill has no room for a body)
  const index = await turnIndex(ws, 'ship')
  await exec(ws, 'cp', [await turnIndex(ws), index]) // now: a turn's treeOf rewrites that one
  const links = await gitlinks(ws, 'ls-tree', '-r', '-z', tree)
  const nested = await nestedRepos(ws, links)
  if (nested.length) throw new Error(`can't ship: ${JSON.stringify(nested[0])} ${nested.length > 1 ? `and ${nested.length - 1} more are git repos` : 'is a git repo'} inside this workspace that ${ws.base} and your checkout don't both have as a submodule, and a repo's config can run a program as you. Delete the folder, or add the submodule on ${ws.base} in your checkout first, then ship again`)
  const sw = await swapped(ws, links)
  if (sw.length) throw new Error(`can't ship: the submodule ${JSON.stringify(sw[0])}${sw.length > 1 ? ` and ${sw.length - 1} more have` : ' has'} a .git that isn't the one git made for it (another repo put in its place), and a repo's config can run a program as you. Delete the folder and run git submodule update --init there (one you made with git init or clone: git submodule absorbgitdirs), then ship again`)
  // gh's and glab's index (below) without the gitlinks: a git status of theirs then goes into no submodule, whatever
  // its .git or its config are by then; it counts each as changed, which only their "uncommitted changes" warning says
  if (links.length) await gAt(ws, index, ['update-index', '--force-remove', '--', ...links])
  // S22: its git runs your hooks from Laki's checked copy, the runners' config checked before each (a host's: as they are)
  const snap = o.allowHooks === 'skip' || ws.host ? undefined : await hooksSnap(ws, all, `${index}.hooks`, o.allowHooks === true)
  const sums = snap ? await runnerSums(ws, all, snap, `${index}.sums`) : undefined
  const script = [
    'set -e',
    // every git from here, gh's and glab's and a submodule's that one of them starts (git hands these on): no fsmonitor
    // program, whatever a repo's config names. Your pre-commit and pre-push hooks run, from Laki's copy (S22: hooksSnap)
    'n=${GIT_CONFIG_COUNT:-0}; export GIT_CONFIG_COUNT=$((n + 1)) "GIT_CONFIG_KEY_$n=core.fsmonitor" "GIT_CONFIG_VALUE_$n=false"',
    ...(snap ? ['n=$GIT_CONFIG_COUNT; export GIT_CONFIG_COUNT=$((n + 1)) "GIT_CONFIG_KEY_$n=core.hooksPath" "GIT_CONFIG_VALUE_$n=$LAKI_HOOKS"'] : []),
    // S22: the runners' config as checked, before each hook and the push (runnerSums)
    'chk() { [ -n "${LAKI_SUMS:-}" ] || return 0; while IFS= read -r l; do f="${l#*  }"; h=$( (sha256sum -- "$f" 2>/dev/null || shasum -a 256 -- "$f" 2>/dev/null) | cut -d" " -f1); [ "$h" = "${l%%  *}" ] || { echo "Ship: hook config changed while shipping ($f): ship again"; exit 1; }; done < "$LAKI_SUMS"; }',
    // S8's Skip them: no hook of any git from here (commit's, push's)
    ...(o.allowHooks === 'skip' ? ['n=$GIT_CONFIG_COUNT; export GIT_CONFIG_COUNT=$((n + 1)) "GIT_CONFIG_KEY_$n=core.hooksPath" "GIT_CONFIG_VALUE_$n=/dev/null"'] : []),
    // the commit: exactly the tree Laki checked ($LAKI_TREE) on the commit it checked from ($LAKI_PARENT), never the
    // worktree's index (the agent's to write while this runs). Your hooks run as git commit runs them, pre-commit on
    // an index of Laki's holding that tree (one that changes it stops the ship: ship again to check that); the branch
    // moves only from $LAKI_PARENT (update-ref's old value), else nothing is committed
    'stp() { { printf "%s\\n" "$1" > "$LAKI_STEP"; } 2>/dev/null || :; }', // V106: where it is, for the sheet
    'hook() { chk; h=$(git rev-parse --git-path "hooks/$1") && shift && if [ -x "$h" ]; then "$h" "$@"; fi; }',
    'trap \'rm -f "$LAKI_INDEX.c" "$LAKI_INDEX.msg" "$LAKI_INDEX.sums"; rm -rf "$LAKI_INDEX.hooks"\' EXIT',
    'w="$LAKI_PARENT"', // what's pushed: the commit checked (or made on it), never what HEAD is by then
    'if [ "$(git rev-parse "$LAKI_PARENT^{tree}")" != "$LAKI_TREE" ]; then',
    '  m="$LAKI_INDEX.msg"; printf "%s\\n" "$LAKI_MSG" | git stripspace > "$m"',
    '  export GIT_INDEX_FILE="$LAKI_INDEX.c"; git read-tree "$LAKI_TREE"',
    '  if [ "$(git config --type=bool core.sparseCheckout || true)" = true ]; then git ls-files -z -d | git update-index -z --skip-worktree --stdin; fi', // F6: a file outside its folders isn't a deleted one to a hook
    '  stp hooks; hook pre-commit',
    '  [ "$(git write-tree)" = "$LAKI_TREE" ] || { echo "Ship: your pre-commit hook changed what goes in the commit: ship again to check and send that"; exit 1; }',
    '  unset GIT_INDEX_FILE',
    '  hook prepare-commit-msg "$m" message',
    '  hook commit-msg "$m"',
    '  stp commit; s=; if [ "$(git config --bool commit.gpgsign || true)" = true ]; then s=-S; fi', // signed as git commit signs (commit-tree doesn't read commit.gpgsign)
    '  c=$(git commit-tree $s "$LAKI_TREE" -p "$LAKI_PARENT" -F "$m")',
    '  git update-ref -m "commit: $(head -n 1 "$m")" HEAD "$c" "$LAKI_PARENT" || { echo "Ship: the branch moved since Laki checked it (a commit of the agent\'s?): ship again"; exit 1; }',
    '  git read-tree --reset HEAD || echo "Ship: the worktree\'s index is busy: git status may look off until its next add"', // the worktree's index as committed, as git commit leaves it
    '  w="$c"',
    '  hook post-commit || true',
    'fi',
    ...(mode === 'commit' ? [] : ['chk', 'stp push', 'git push origin "${w}:refs/heads/${LAKI_BRANCH}"', 'git branch -q -u "origin/$LAKI_BRANCH" "$LAKI_BRANCH" 2>/dev/null || true']),
    ...(mode !== 'pr'
      ? []
      : [
          // the worktree's index is the agent's to write, still running: a gitlink it puts back after read-tree would send a
          // git status of gh's or glab's in. Theirs reads Laki's instead (turnsTidy clears it), its stat data kept
          'stp pr; export GIT_INDEX_FILE="$LAKI_INDEX"',
          // a PR made now (not the branch's one already there) leaves $LAKI_MADE: bodyKeep keeps what its body was
          lab ? gitlab.shipMr({ title: !!prTitle, draft: o.draft, reviewers: !!reviewers.length }) : `gh pr view "$LAKI_BRANCH"${R} --json url -q .url 2>/dev/null || { gh pr create ${prTitle ? '--title "$LAKI_TITLE" --body "$LAKI_BODY"' : '--fill'}${o.draft ? ' --draft' : ''}${reviewers.length ? ' --reviewer "$LAKI_REVIEWERS"' : ''}${R} --head "$LAKI_HEAD"${B} && : > "$LAKI_MADE"; }`,
        ]),
  ].join('\n')
  const agent = callerAgent(o.from) ?? o.agent
  const words: Record<string, string> = prTitle ? { LAKI_TITLE: prTitle, LAKI_BODY: body ?? '' } : {}
  const made = `${index}.made`
  const stepAt = `${index}.step`
  await exec(ws, 'rm', ['-f', made, stepAt]).catch(() => {}) // a ship's before that never got to its scan
  // R162: POSIX sh, run by sh: your login shell (zsh and fish don't read it the same) only gives it its PATH
  const tab = replaceTab(ws.id, 'ship', `exec /bin/sh -c ${q(script)}`, { LAKI_MSG: withTrailers(message, trailersOf(ws)), LAKI_BRANCH: ws.branch, LAKI_TREE: tree, LAKI_PARENT: parent, LAKI_INDEX: index, LAKI_STEP: stepAt, LAKI_MADE: made, ...(snap && { LAKI_HOOKS: snap }), ...(sums && { LAKI_SUMS: sums }), ...words, ...(reviewers.length && { LAKI_REVIEWERS: reviewers.join(',') }), ...(lab ? { LAKI_BASE: base } : { LAKI_HEAD: head, ...(B && { LAKI_BASE: base }) }), ...(repo && { LAKI_REPO: repo }) }, undefined, agent, o)
  shipBegan(ws, tab.id, shipStepsOf(mode), stepAt)
  sessions.get(tab.id)!.onExit = code => {
    changed()
    const over = shipEnded(ws, tab.id, code === 0, stepAt)
    pushedMaybe(ws.id) // pushed: the timer's scans ask gh for its PR again
    void scanPRs(false, undefined, 'ship').finally(() => {
      const pr = prs.get(ws.id)
      if (mode === 'pr') void over.then(() => shipPr(ws.id, tab.id, pr))
      if (code === 0 && pr) void bodyKeep(ws, pr, made)
      else void exec(ws, 'rm', ['-f', made]).catch(() => {}) // no PR to keep a body of: the mark goes
      widgetEvent('ship.done', { ok: code === 0, exit: code, ...(pr && { pr: { url: pr.url, number: pr.number } }), ...causeRun(o) }, ws.id, tab, causeEv(agent, o))
    })
  }
  return tab
}

// Update description: Ship keeps, as it makes a PR, its body's hash and how big the diff was then (ws.prBody); once the
// branch's diff grew by a third (files or lines), the Ship sheet offers a new draft of the body, shipWords' as the first,
// shown against the PR's own, and puts it there on a yes (gh pr edit, glab mr update). A body that isn't the one Laki
// wrote (someone edited it) is never replaced unless the user picks Laki's (replace): an agent can't
type Size = { files: number; lines: number }
const hashOf = (s: string) => createHash('sha256').update(s.replace(/\r\n/g, '\n').trim()).digest('hex')
// the branch's commits against its base (what the PR has, unpushed commits too): files, lines added and deleted
async function sizeOf(ws: Workspace): Promise<Size> {
  const rows = (await git(ws, 'diff', '--numstat', `${await baseRef(ws)}...HEAD`)).split('\n').filter(Boolean)
  return { files: rows.length, lines: rows.reduce((n, r) => n + (Number(r.split('\t')[0]) || 0) + (Number(r.split('\t')[1]) || 0), 0) }
}
// the PR's whole body as its forge has it now (the scan's is cut at 4,000 characters)
async function bodyNow(ws: Workspace, pr: PR) {
  if (pr.forge === 'gitlab') return String(JSON.parse(String((await exec(ws, 'glab', ['mr', 'view', String(pr.number), '--output', 'json'], { timeout: 30000 })).stdout)).description ?? '')
  return String(JSON.parse(String((await exec(ws, 'gh', ['pr', 'view', '--json', 'body', '-R', repoOf(pr), '--', pr.url], { timeout: 30000 })).stdout)).body ?? '')
}
// grew by a third or more (and grew)
export const outgrown = (was: Size, now: Size) => (now.files > was.files && now.files * 3 >= was.files * 4) || (now.lines > was.lines && now.lines * 3 >= was.lines * 4)
// the ship's end: a PR it made (the script's $LAKI_MADE) has its body and the diff's size kept
async function bodyKeep(ws: Workspace, pr: PR, made: string) {
  if (!(await exec(ws, 'rm', [made]).then(() => true, () => false))) return // the PR was there already: its body isn't Laki's
  try {
    const [body, size] = await Promise.all([bodyNow(ws, pr), sizeOf(ws)])
    ws.prBody = { pr: pr.number, hash: hashOf(body), ...size }
    save()
  } catch (e) {
    wsLog(ws, `ship: the PR's description not kept for Update description: ${(e as Error).message}`)
  }
}
// shipDraft's: the diff outgrew the description Ship wrote (none: undefined)
async function grownOf(ws: Workspace) {
  const pr = prs.get(ws.id)
  const rec = ws.prBody
  if (!pr || pr.state !== 'OPEN' || rec?.pr !== pr.number) return
  const now = await sizeOf(ws).catch(() => undefined)
  return now && outgrown(rec, now) ? { was: { files: rec.files, lines: rec.lines }, now } : undefined
}
// no body: the PR's description now, a new draft (shipWords', the Done check's section when it's this tree's) and edited
// (not what Laki wrote); a body: put on the PR (edited: only with replace, the user's pick), then as a read of it
export async function shipBody(o: GateOpts & { ws: string; body?: string; replace?: boolean }): Promise<{ current: string; draft: string; edited: boolean; was?: Size; now: Size }> {
  const ws = findWs(o.ws)
  const pr = prs.get(ws.id)
  if (!pr || pr.state !== 'OPEN') throw new Error(`${ws.name ?? ws.id} has no open PR`)
  const rec = ws.prBody?.pr === pr.number ? ws.prBody : undefined
  const current = await bodyNow(ws, pr).catch(e => Promise.reject(new Error(pr.forge === 'gitlab' ? gitlab.glabSays(e, `MR !${pr.number}`) : ghSays(e, `PR #${pr.number}`))))
  const edited = !rec || hashOf(current) !== rec.hash
  if (o.body === undefined) {
    const tree = (await git(ws, 'rev-parse', 'HEAD^{tree}')).trim()
    const closes = await closesOf(ws).catch(() => undefined) // its Closes #n kept
    const draft = (d => (closes ? withCloses(d, closes.number) : d))([(await shipWords(ws)).body.trim(), await proofOf(ws, tree, false)].filter(Boolean).join('\n\n'))
    return { current, draft, edited, ...(rec && { was: { files: rec.files, lines: rec.lines } }), now: await sizeOf(ws) }
  }
  const body = String(o.body)
  if (!body.trim()) throw new Error('the description is empty')
  if (o.replace && agentCaller(o.from)) throw new Error("an agent never replaces a PR description someone edited: it's the user's pick")
  if (edited && !o.replace) throw new Error(`${pr.forge === 'gitlab' ? `MR !${pr.number}` : `PR #${pr.number}`}'s description isn't the one Laki wrote (someone edited it): pick theirs or Laki's (laki ship --update-body --replace)`)
  if (pr.forge === 'gitlab') await exec(ws, 'glab', ['mr', 'update', String(pr.number), `--description=${body}`], { timeout: 30000 }).catch(e => Promise.reject(new Error(gitlab.glabSays(e, `MR !${pr.number}`))))
  else await exec(ws, 'gh', ['pr', 'edit', `--body=${body}`, '-R', repoOf(pr), '--', pr.url], { timeout: 30000 }).catch(e => Promise.reject(new Error(ghSays(e, `PR #${pr.number}`))))
  const size = await sizeOf(ws).catch(() => ({ files: 0, lines: 0 }))
  ws.prBody = { pr: pr.number, hash: hashOf(body), ...size }
  pr.body = body.slice(0, 4000)
  save()
  changed()
  wsLog(ws, `${pr.forge === 'gitlab' ? 'MR' : 'PR'} #${pr.number}'s description updated (${size.files} files, ${size.lines} lines)${edited ? ', in place of an edited one' : ''}`)
  return { current: body, draft: body, edited: false, ...(rec && { was: { files: rec.files, lines: rec.lines } }), now: size }
}
