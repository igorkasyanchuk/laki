// Events from outside Laki (workflows' and extensions' on:): issue.labeled, read from each GitHub project's issue
// events, and webhook, a POST to a small server of its own. Both carry outsiders' text (an issue's body, a request's):
// it reaches a prompt only through a workflow's {{event.*}}, and a run they start is refused what an agent's event is
// (workflow.ts fromEvent's agent: commands, webhooks, bypass permissions). No core state of its own but each project's
// issueMark and settings.inHooks; the secrets by keychain.ts (`hook:<name>`: the Keychain where it's on, else
// <data>/hooks/<name>, 0600; a file there from before is moved in as it's read).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readdirSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { InHook, Project } from '../shared/types.ts'
import * as cs from './codespace.ts'
import { branches, changed, findProject, firstLine, ghCount, git, log, onGitHub, prs, save, state } from './core.ts'
import { alertShow, popupShow } from './alerts.ts'
import { safeOn } from './safe.ts'
import { redact } from './share.ts'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { dir } from './dir.ts'
import { ghRun } from './ghAccount.ts'
import { ghLogin, quotaLow } from './pr.ts'
import { scheduleHook } from './schedule.ts'
import { AGAIN, hookPublish } from './remote.ts'
import { keyFiles, keyRead, keySave, keysLocked, keyWrite } from './keychain.ts'
import { register } from './ticks.ts'
import { eventHooks, listened, widgetEvent } from './widgetEvents.ts'

export const BODY_CUT = 8000 // an issue's body in the event, cut there

// ---------- issue.labeled: once a minute (slow while idle), each GitHub project on this Mac, while some workflow or
// extension listens: gh api repos/{o}/{r}/issues/events with If-None-Match (a 304 costs no quota). Each `labeled` event
// on an issue (not a PR) newer than the project's mark emits issue.labeled; the first read only sets the mark, kept in
// state.json, so a restart doesn't fire again. Waits while GitHub's GraphQL quota is low, as the PR scans do.
// An SSH host's project too: its origin read there once (hostRepo), then gh asks GitHub from this Mac as for any other.
// W70: past 50 events since the last look, the pages after it too (PAGES)
// #3: the same feed's PR events too: pr.labeled, pr.unlabeled, pr.review_requested (event.reviewer or .team, event.me:
// you were asked); and pr.new_commits from the open PRs' heads (prHeadsOf), once a PR's head stays put PR_QUIET
const ISSUE_EVENTS = ['issue.labeled', 'pr.labeled', 'pr.unlabeled', 'pr.review_requested']
// the projects being read: a pass that outlives its tick runs beside the next one, and two reads of one project would
// start from the same marks and say each event twice; the others go on (a hung read holds up its own project alone)
const reading = new Set<string>()
export async function issueTick(now = Date.now()) {
  const feed = ISSUE_EVENTS.some(e => listened(e))
  const heads = listened('pr.new_commits')
  const base = BASE_EVENTS.some(e => listened(e))
  if ((!feed && !heads && !base) || (await quotaLow(now))) return
  for (const p of state.projects) {
    if (p.archived || p.kind || p.git === false || (!p.host && !onGitHub(p.path)) || reading.has(p.id)) continue
    reading.add(p.id)
    try {
      if (feed) await issuesOf(p, now).catch(e => log(`issue.labeled ${p.name}: ${firstLine(e)}`))
      if (heads) await prHeadsOf(p, now).catch(e => log(`pr.new_commits ${p.name}: ${firstLine(e)}`))
      if (base && BASE_EVENTS.some(e => listened(e, p.id))) await baseOf(p, now).catch(e => log(`base CI ${p.name}: ${firstLine(e)}`))
    } finally {
      reading.delete(p.id)
    }
  }
  quietOut(now)
}
// W2: base.failed / base.fixed: the default branch's CI (gh run list on it), each GitHub project's while one of its
// workflows or extensions (or a global one) listens: no gh call otherwise. Its state: the newest commit with a run ended
// on it, fail when its latest run of a workflow failed, else pass; in memory (baseSeen), the first read since start only
// noted, so a restart fires nothing and an unknown one going red neither. pass → fail: base.failed once (its failing
// check, the commit, the PR its title names, its failed log's tail redacted), fail → pass: base.fixed. From GitHub as
// issue.labeled is: anyone's words, fenced in a prompt (GH_EVENTS) and a run refused what an agent's event is. A
// fork's pull_request run on the branch isn't the branch's. ponytail: the newest 20 runs; the PR from its title's (#n)
const BASE_EVENTS = ['base.failed', 'base.fixed']
const LOG_TAIL = 4000
const FAILED = /^(failure|timed_out|startup_failure)$/
export const baseSeen = new Map<string, { state: 'pass' | 'fail'; sha: string }>()
async function baseOf(p: Project, now: number) {
  const repo = await repoOf(p, now)
  if (!repo) return
  const branch = (await branches(p.id)).main || 'main'
  const gh = (args: string[]) => (ghCount(args), ghRun(p, 'gh', args, { cwd: p.host ? homedir() : p.path, timeout: 30000, maxBuffer: 16 << 20 }).then(r => String(r.stdout)))
  type R = { databaseId?: number; status?: string; conclusion?: string; headSha?: string; workflowName?: string; displayTitle?: string; url?: string; event?: string }
  const runs = (JSON.parse((await gh(['run', 'list', '--repo', repo, '--branch', branch, '--limit', '20', '--json', 'databaseId,status,conclusion,headSha,workflowName,displayTitle,url,event'])) || '[]') ?? []) as R[]
  const ended = runs.filter(r => r?.status === 'completed' && !/^pull_request/.test(r.event ?? ''))
  const sha = ended[0]?.headSha
  if (!sha || runs.some(r => r?.headSha === sha && r.status !== 'completed' && !/^pull_request/.test(r.event ?? ''))) return // still running there: the state stands
  const latest = new Map<string, R>() // each workflow's newest run on that commit (a re-run's after a failure counts)
  for (const r of ended) if (r.headSha === sha && !latest.has(r.workflowName ?? '')) latest.set(r.workflowName ?? '', r)
  const failed = [...latest.values()].find(r => FAILED.test(r.conclusion ?? ''))
  const was = baseSeen.get(p.id)
  baseSeen.set(p.id, { state: failed ? 'fail' : 'pass', sha })
  if (!was || was.state === (failed ? 'fail' : 'pass')) return
  const one = failed ?? ended[0]
  const pr = Number(/\(#(\d+)\)\s*$/.exec(one.displayTitle ?? '')?.[1]) || undefined
  const from = { from: { agent: 'github' } }
  const head = { project: { id: p.id, name: p.name }, base: { branch, sha, check: one.workflowName ?? '', title: String(one.displayTitle ?? ''), url: one.url, ...(pr && { pr }) } }
  if (!failed) return void widgetEvent('base.fixed', head, undefined, undefined, from)
  const log = await gh(['run', 'view', String(failed.databaseId), '--repo', repo, '--log-failed']).catch(() => '')
  widgetEvent('base.failed', { ...head, base: { ...head.base, log: redact(log).slice(-LOG_TAIL) } }, undefined, undefined, from)
}
// a PR's workspace here (its PR scan found it): the event goes to it, so a run that runs here uses it, and a second
// event while one of its runs is live starts none (workflow.ts fromEvent)
const prWs = (p: Project, n: unknown) => state.workspaces.find(w => w.project === p.id && !w.archived && prs.get(w.id)?.number === n)?.id
// an SSH host's project's GitHub repo, by its id: its origin read over SSH, kept an hour (none: asked again in 10
// minutes, a host that was down)
const hostRepo = new Map<string, { repo?: string; at: number }>()
export async function repoOf(p: Project, now: number) {
  if (!p.host) return cs.ghRepo(await git(p, 'remote', 'get-url', 'origin').catch(() => ''))
  const had = hostRepo.get(p.id)
  if (had && now - had.at < (had.repo ? 3600e3 : 10 * 60_000)) return had.repo
  const repo = cs.ghRepo(await git(p, 'remote', 'get-url', 'origin').catch(() => '')) || undefined
  hostRepo.set(p.id, { repo, at: now })
  return repo
}
// one page of a feed's list (gh api -i: its headers first): undefined for a 304, nothing new since its ETag
async function feedPage<T>(p: Project, path: string, etag?: string): Promise<{ list: T[]; etag?: string } | undefined> {
  const args = ['api', '-i', path, ...(etag ? ['-H', `If-None-Match: ${etag}`] : [])]
  ghCount(args)
  const out = await ghRun(p, 'gh', args, { cwd: p.host ? homedir() : p.path, timeout: 20000, maxBuffer: 16 << 20 }).then( // a host's folder isn't on this Mac
    r => String(r.stdout),
    e => (/\b304\b/.test(`${e.stdout ?? ''}${e.stderr ?? ''}`) ? '' : Promise.reject(e)), // gh may call a 304 a failure
  )
  const cut = out.search(/\r?\n\r?\n/)
  const head = cut < 0 ? out : out.slice(0, cut)
  if (!out || /^HTTP\/[\d.]+ 304/.test(head)) return
  const list = JSON.parse(out.slice(cut).trim() || '[]') as T[] | null
  if (!Array.isArray(list)) return
  return { list, etag: /^etag:\s*(.+?)\s*$/im.exec(head)?.[1] }
}
const PER = 50 // a page
const PAGES = 5 // W70: read back through at most, past the first one's mark (the Mac slept, a busy repo)
async function issuesOf(p: Project, now: number) {
  const repo = await repoOf(p, now)
  if (!repo) return
  const mark = p.issueMark
  const path = `repos/${repo}/issues/events?per_page=${PER}`
  type IssueEvent = { id?: unknown; event?: unknown; label?: { name?: unknown }; actor?: { login?: unknown }; requested_reviewer?: { login?: unknown }; requested_team?: { slug?: unknown }; issue?: { number?: unknown; title?: unknown; html_url?: unknown; body?: unknown; pull_request?: unknown } }
  const first = await feedPage<IssueEvent>(p, path, mark?.etag)
  if (!first) return // nothing new
  const { etag } = first
  // W70: the newest page may not reach the mark: the ones after it too, till one does. The mark moves only once all are
  // read, so a page that fails (or a low quota) leaves it, and the next tick reads them again
  const byId = new Map<number, IssueEvent>()
  let last = first.list
  const reached = () => (last.length < PER || Math.min(...last.map(e => Number(e?.id)).filter(Number.isFinite)) <= mark!.id)
  const take = (l: IssueEvent[]) => l.forEach(e => byId.set(Number(e?.id), e)) // a page may shift as another is read: each id once
  take(last)
  for (let n = 2; mark && !reached() && n <= PAGES; n++) {
    if (await quotaLow(now)) return
    const next = await feedPage<IssueEvent>(p, `${path}&page=${n}`)
    if (!next) return
    take((last = next.list))
  }
  const events = [...byId.values()].sort((a, b) => Number(b?.id) - Number(a?.id)) // newest first, as a page is
  const top = Math.max(mark?.id ?? 0, ...events.map(e => Number(e?.id)).filter(Number.isFinite))
  const me = mark && events.some(e => e?.event === 'review_requested' && Number(e.id) > mark.id) ? (await ghLogin(p.host ? { path: homedir() } : p)).toLowerCase() : '' // this Mac's gh: it read the events
  if (mark)
    for (const e of [...events].reverse()) {
      const i = e?.issue
      if (!(Number(e?.id) > mark.id) || !i) continue
      const base = { project: { id: p.id, name: p.name }, number: i.number, title: String(i.title ?? ''), url: i.html_url, by: e.actor?.login }
      const gh = { from: { agent: 'github' } }
      if (!i.pull_request) {
        if (e.event === 'labeled') widgetEvent('issue.labeled', { ...base, label: String(e.label?.name ?? ''), body: String(i.body ?? '').slice(0, BODY_CUT) }, undefined, undefined, gh)
      } else if (e.event === 'labeled' || e.event === 'unlabeled') widgetEvent(`pr.${e.event}`, { ...base, label: String(e.label?.name ?? '') }, prWs(p, i.number), undefined, gh)
      else if (e.event === 'review_requested') {
        const reviewer = typeof e.requested_reviewer?.login === 'string' ? e.requested_reviewer.login : undefined
        widgetEvent('pr.review_requested', { ...base, ...(reviewer && { reviewer }), ...(typeof e.requested_team?.slug === 'string' && { team: e.requested_team.slug }), me: !!me && reviewer?.toLowerCase() === me }, prWs(p, i.number), undefined, gh)
      }
    }
  p.issueMark = { id: top, ...(etag && { etag }) }
  save()
  if (mark && !reached()) { // after them: it's its Last events' newest line
    const oldest = (events.at(-1) as { created_at?: unknown } | undefined)?.created_at
    const why = `more than ${PER * PAGES} events came since the last look: the ones before ${typeof oldest === 'string' ? oldest : 'these'} were not read`
    log(`issue.labeled ${p.name}: ${why}`)
    eventHooks.missed?.(ISSUE_EVENTS, p.id, why)
  }
}

// pr.new_commits: the open PRs' heads (gh api pulls, with If-None-Match: a 304 costs no quota), the first read only noted
// (p.prHeads, kept in state.json); a new head waits PR_QUIET (pushes come in runs) and goes out once it stays put.
// W70: by when each changed, so a push is on the first page whatever the count of open PRs: one read a tick; the first read
// notes up to PAGES of them, and a full page keeps the heads of those past it. ponytail: over 50 changed between two ticks,
// or the 251st PR's first push, isn't heard; the quiet period is fixed (LAKI_PR_QUIET_MS: tests')
const PR_QUIET = () => Number(process.env.LAKI_PR_QUIET_MS) || 5 * 60_000
const quiet = new Map<string, { at: number; p: Project; payload: Record<string, unknown> }>()
async function prHeadsOf(p: Project, now: number) {
  const repo = await repoOf(p, now)
  if (!repo) return
  const had = p.prHeads
  type Pull = { number?: unknown; title?: unknown; html_url?: unknown; head?: { sha?: unknown; ref?: unknown }; user?: { login?: unknown } }
  const path = `repos/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=${PER}`
  const first = await feedPage<Pull>(p, path, had?.etag)
  if (!first) return
  const pulls = [...first.list]
  for (let n = 2, last = first.list; !had && last.length >= PER && n <= PAGES; n++) pulls.push(...(last = (await feedPage<Pull>(p, `${path}&page=${n}`))?.list ?? []))
  const shas: Record<string, string> = {}
  for (const x of pulls) {
    const n = Number(x?.number)
    const sha = x?.head?.sha
    if (!Number.isInteger(n) || typeof sha !== 'string') continue
    shas[n] = sha
    if (had && had.shas[n] !== undefined && had.shas[n] !== sha)
      quiet.set(`${p.id}:${n}`, { at: now, p, payload: { project: { id: p.id, name: p.name }, number: n, title: String(x.title ?? ''), url: x.html_url, branch: x.head?.ref, sha, by: x.user?.login } })
  }
  // closed or merged meanwhile: by the read alone, before the old heads below. ponytail: one pushed, then 50 others changed within PR_QUIET, goes too
  for (const k of quiet.keys()) if (k.startsWith(`${p.id}:`) && !(k.slice(p.id.length + 1) in shas)) quiet.delete(k)
  if (first.list.length >= PER) for (const [n, sha] of Object.entries(had?.shas ?? {}).slice(-1000)) shas[n] ??= sha // a full page: the others may be past it
  p.prHeads = { shas, ...(first.etag && { etag: first.etag }) }
  save()
}
function quietOut(now: number) {
  for (const [k, q] of quiet)
    if (now - q.at >= PR_QUIET()) quiet.delete(k), widgetEvent('pr.new_commits', q.payload, prWs(q.p, q.payload.number), undefined, { from: { agent: 'github' } })
}

// ---------- webhook: a server of its own on 127.0.0.1 and a random port, never the daemon's. Only POST /hook/<name>,
// a body up to 1 MB, RATE signed ones a minute per hook, none once FAILS_MAX failed its check that minute; nothing else (no /rpc, no pages). Each request is checked against its
// hook's secret: GitHub's X-Hub-Signature-256 (HMAC-SHA256 of the raw body), Linear's Linear-Signature (the same, in
// hex), else X-Laki-Signature (sha256= HMAC-SHA256 of `<X-Laki-Timestamp>.<raw body>`) or, unless the hook is signed,
// X-Laki-Key. A failed check is a 401, logged once a minute per hook (never the secret or a signature). Then webhook { name, event (X-GitHub-
// Event, else the body's type), body }. Expose: a quick cloudflared tunnel, or tailscale funnel, to that port only
const BODY_MAX = 1 << 20
const RATE = 60
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/
const secretsDir = () => join(dir, 'hooks')
export const hookKey = (name: string) => `hook:${name}` // its Keychain item (kcWarm's too: main.ts)
// a hook's name only: never a path out of <data>/hooks
keyFiles(() => readdirSync(secretsDir()).filter(n => NAME.test(n)).map(n => [hookKey(n), join(secretsDir(), n)])) // keychain.ts keySweep's
const secretOf = (name: string) => (NAME.test(name) ? keyRead(hookKey(name), join(secretsDir(), name)) : undefined)
const hooks = (): InHook[] => (Array.isArray(state.settings?.inHooks) ? state.settings!.inHooks! : [])
let server: Server | undefined
let port = 0
type Pub = { via: 'cloudflared' | 'tailscale'; url?: string; down?: string; downAt?: number /* R185: since when */; upAt?: number; stop: () => void; unsigned?: true /* exposed with a key hook unsigned, as asked */ }
let pub: Pub | undefined
const seen = new Map<string, { at: number; n: number }>() // a hook's requests this minute
const told = new Map<string, number>() // a hook's last 401 logged
// a hook's failed checks this minute: past FAILS_MAX, every request to it is 429 until the minute ends, its body never
// read nor hashed (an outsider who knows the address can't make it read and HMAC 1 MB bodies without end). ponytail: a
// signed one too in that minute: the window is one minute, kept simple
const fails = new Map<string, { at: number; n: number; refused: number }>()
const FAILS_MAX = 30
const MINUTE = () => Number(process.env.LAKI_HOOK_MINUTE_MS) || 60_000 // tests' knob

const eq = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
const mac = (secret: string, ...parts: (string | Buffer)[]) => parts.reduce((m, x) => m.update(x), createHmac('sha256', secret)).digest('hex')
// only: a signed 'key' hook, whose X-Laki-Key alone is refused. X-Laki-Signature sent: it's checked, never the key
export function signed(kind: InHook['kind'], secret: string, raw: Buffer, h: IncomingMessage['headers'], only = false) {
  if (kind === 'github') return eq(String(h['x-hub-signature-256'] ?? ''), `sha256=${mac(secret, raw)}`)
  if (kind === 'linear') return eq(String(h['linear-signature'] ?? ''), mac(secret, raw))
  const sig = h['x-laki-signature']
  const ts = String(h['x-laki-timestamp'] ?? '')
  if (sig !== undefined || only) return !!ts && eq(String(sig ?? ''), `sha256=${mac(secret, `${ts}.`, raw)}`)
  return eq(String(h['x-laki-key'] ?? ''), secret)
}

// S11: a signed request sent again (one captured on its way) runs nothing: GitHub's X-GitHub-Delivery (required) and
// its X-Hub-Signature-256 (a copy with a new delivery id of its own is the same body), and Linear's signature are remembered REPLAY_MS, and Linear's webhookTimestamp must be within it; on disk too, so a restart forgets
// none (<data>/hook-deliveries.json, 0600, as main.ts' e2e-salts.json). An X-Laki-Key hook's sender may say both too:
// X-Laki-Timestamp (Unix ms, or seconds) within REPLAY_MS, X-Laki-Id once within it. ponytail: optional, and not signed (the key
// itself goes in clear): a sender that sends neither has no copy told apart. One with X-Laki-Signature: its timestamp
// required (and signed), the signature itself once within it (an X-Laki-Id changed on a copy doesn't let it in)
const REPLAY_MS = 600_000
const DELIVERIES = join(dir, 'hook-deliveries.json')
const deliveries = new Map<string, number>(Object.entries((readJson<Record<string, unknown>>(DELIVERIES) ?? {}) as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number' && Date.now() - e[1] <= REPLAY_MS))
// R362: a check only, its keys to remember (keep) once Laki takes the request: one refused for now (429, 503) may come again
export function replayed(name: string, kind: InHook['kind'], h: IncomingMessage['headers'], body: unknown, now = Date.now()): string | string[] {
  for (const [k, at] of deliveries) if (now - at > REPLAY_MS) deliveries.delete(k)
  let id = ''
  let also = '' // GitHub's: its body's signature too, so a copy with a fresh X-GitHub-Delivery of its own is still a copy
  if (kind === 'github') {
    id = String(h['x-github-delivery'] ?? '').trim().slice(0, 200)
    if (!id) return 'no X-GitHub-Delivery: GitHub sends one with every delivery'
    also = `sig:${String(h['x-hub-signature-256'] ?? '').slice(0, 200)}`
  }
  if (kind === 'linear') {
    const at = Number((body as { webhookTimestamp?: unknown } | null)?.webhookTimestamp)
    if (!Number.isFinite(at) || Math.abs(now - at) > REPLAY_MS) return 'too old: webhookTimestamp past 10 minutes'
    id = String(h['linear-signature'] ?? '')
  }
  if (kind === 'key') {
    const ts = h['x-laki-timestamp']
    const sig = h['x-laki-signature']
    if (sig !== undefined && ts === undefined) return 'no X-Laki-Timestamp: a signed request needs one'
    if (ts !== undefined) {
      const n = Number(ts)
      const at = n < 1e12 ? n * 1000 : n
      if (!Number.isFinite(at) || Math.abs(now - at) > REPLAY_MS) return 'too old: X-Laki-Timestamp past 10 minutes'
    }
    id = sig !== undefined ? `sig:${String(sig).slice(0, 200)}` : String(h['x-laki-id'] ?? '').slice(0, 200)
  }
  const keys = id ? [id, also].filter(Boolean).map(x => `${name}\0${x}`) : []
  return keys.some(k => deliveries.has(k)) ? 'replayed: that delivery came already' : keys
}
// no await between replayed and this: two copies sent at once would both pass
function keep(keys: string[], now: number) {
  if (!keys.length) return
  for (const k of keys) deliveries.set(k, now)
  try {
    writeAtomic(DELIVERIES, JSON.stringify(Object.fromEntries(deliveries)), 0o600) // before it runs: a crash then can't let its copy in
  } catch (e) {
    log(`webhooks: deliveries not kept on disk (${(e as Error).message}): a restart forgets them`)
  }
}
// Settings › Webhooks' row: each hook's last answer and last refusal since the daemon started, in memory only (never a
// body, a header or a signature)
type Refusal = { at: number; code: number; why: 'signature' | 'replayed' | 'too many' | 'locked' | 'over 1 MB' | 'safe mode' }
const lastOf = new Map<string, { at: number; code: number }>()
const refusedOf = new Map<string, Refusal>()
// R362: the last hour's refusals by reason, for its row. ponytail: the newest 1,000 of a hook's, so a flood reads 1000
const hourOf = new Map<string, Refusal[]>()
const hourLeft = (name: string, now = Date.now()) => (hourOf.get(name) ?? []).filter(r => now - r.at < 3600_000).slice(-1000)
const hourSaid = (name: string) => hourLeft(name).reduce<Record<string, number>>((o, r) => ((o[r.why] = (o[r.why] ?? 0) + 1), o), {})
function answer(res: ServerResponse, code: number, body: object) {
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}
function onRequest(req: IncomingMessage, res: ServerResponse) {
  const name = /^\/hook\/([^/?#]+)$/.exec(new URL(req.url ?? '', 'http://x').pathname)?.[1] ?? ''
  const hook = hooks().find(h => h.name === name)
  if (req.method !== 'POST' || !hook) return void (answer(res, 404, { error: 'not found' }), req.resume())
  const now = Date.now()
  const reply = (code: number, body: object, why?: Refusal['why']) => {
    lastOf.set(name, { at: now, code })
    if (why) refusedOf.set(name, { at: now, code, why }), (l => (l.push({ at: now, code, why }), l.length > 2000 && hourOf.set(name, hourLeft(name, now))))(hourOf.get(name) ?? hourOf.set(name, []).get(name)!)
    answer(res, code, body)
  }
  const f = fails.get(name)
  if (f && now - f.at < MINUTE() && f.n >= FAILS_MAX) {
    f.refused++
    if (now - (told.get(`${name}:429`) ?? 0) > 60000) told.set(`${name}:429`, now), log(`webhook ${name}: ${f.n} failed checks this minute: refusing it until the minute ends (${f.refused} refused so far)`)
    res.setHeader('retry-after', String(Math.ceil((f.at + MINUTE() - now) / 1000)))
    res.setHeader('connection', 'close') // its body unread: the answer goes out first, then the socket closes
    return void (res.once('finish', () => req.destroy()), reply(429, { error: 'too many failed checks' }, 'too many'))
  }
  const chunks: Buffer[] = []
  let size = 0
  req.on('data', (c: Buffer) => {
    size += c.length
    if (size > BODY_MAX) return void (reply(413, { error: 'over 1 MB' }, 'over 1 MB'), req.destroy())
    chunks.push(c)
  })
  req.on('end', () => {
    if (size > BODY_MAX) return
    const raw = Buffer.concat(chunks)
    const secret = secretOf(name)
    // wrapped in the Keychain and Laki's window closed: not a bad signature, said as what it is
    if (!secret && keysLocked().includes(hookKey(name))) {
      if (now - (told.get(name) ?? 0) > 60000) told.set(name, now), log(`webhook ${name}: refused a request: its secret is locked in the Keychain while Laki's window is closed (Settings › Security › With Laki closed)`)
      return reply(503, { error: 'locked' }, 'locked')
    }
    const only = hook.kind === 'key' && (hook.signed === true || (!!pub && !pub.unsigned)) // exposed: one added or unsigned since is signed only, unless Expose was asked with it
    if (!secret || !signed(hook.kind, secret, raw, req.headers, only)) {
      const what = hook.kind !== 'key' ? `${hook.kind} signature` : only || req.headers['x-laki-signature'] !== undefined ? 'X-Laki-Signature' : 'X-Laki-Key'
      if (now - (told.get(name) ?? 0) > 60000) told.set(name, now), log(`webhook ${name}: refused a request that failed its ${what} check`)
      const g = fails.get(name)
      fails.set(name, g && now - g.at < MINUTE() ? { ...g, n: g.n + 1 } : { at: now, n: 1, refused: 0 })
      return reply(401, { error: 'signature' }, 'signature')
    }
    let body: unknown = raw.toString('utf8')
    try {
      body = JSON.parse(String(body))
    } catch {
      body = String(body).slice(0, BODY_CUT)
    }
    const again = replayed(name, hook.kind, req.headers, body, now)
    if (typeof again === 'string') return reply(409, { error: again }, 'replayed')
    // R362: nothing on it starts now: its sender is told to come again, and it isn't remembered
    if (safeOn()) return void (res.setHeader('retry-after', '300'), reply(503, { error: 'safe mode' }, 'safe mode'))
    // RATE a minute, of the signed ones only: an outsider's unsigned requests can't use up a hook's minute
    const s = seen.get(name)
    const slot = s && now - s.at < MINUTE() ? s : { at: now, n: 0 }
    seen.set(name, slot)
    if (++slot.n > RATE) return void (res.setHeader('retry-after', String(Math.ceil((slot.at + MINUTE() - now) / 1000))), reply(429, { error: 'too many: 60 a minute' }, 'too many'))
    keep(again, now)
    const event = String(req.headers['x-github-event'] ?? (body && typeof body === 'object' ? ((body as { type?: unknown; action?: unknown }).type ?? (body as { action?: unknown }).action ?? '') : ''))
    const p = hook.project ? state.projects.find(x => x.id === hook.project) : undefined
    widgetEvent('webhook', { name, event, body, ...(p && { project: { id: p.id, name: p.name } }) }, undefined, undefined, { from: { agent: 'webhook' } })
    scheduleHook(name, event, body, p?.id) // scheduled tasks on this webhook: its body fenced in their prompt
    reply(202, { ok: true })
  })
}
export const hookPort = () => port // botVault.ts: never a bot's site
export function hookServe() {
  if (server || !hooks().length) return
  for (const h of hooks()) secretOf(h.name) // read now: a wrapped one unwraps as the window connects, not on its first request
  const s = (server = createServer(onRequest))
  // R185: exposed: the port its tunnel (tailscale's funnel) and its senders know; taken meanwhile: another
  let want = state.hookPub?.port ?? 0
  s.on('error', e => {
    if (!want || port || server !== s) return log('webhook server', e)
    log(`webhooks: port ${want}: ${(e as NodeJS.ErrnoException).code ?? e.message}: on another one`)
    s.listen((want = 0), '127.0.0.1')
  })
  s.listen(want, '127.0.0.1')
  s.on('listening', () => {
    const a = server?.address()
    port = typeof a === 'object' && a ? a.port : 0
    log(`webhooks on 127.0.0.1:${port}`)
    changed()
    if (state.hookPub && !pub) exposeAgain('Laki started', 0)
  })
}
// shutdown, or the last one gone (its caller forgets hookPub)
export function hookStop() {
  clearTimeout(pubTimer)
  pub?.stop()
  pub = undefined
  server?.close()
  server = undefined
  port = 0
}

// Settings › Webhooks
export function hookList() {
  return { port, ...(pub && { via: pub.via, url: pub.url, down: pub.down }), hooks: hooks().map(h => ({ ...h, local: port ? `http://127.0.0.1:${port}/hook/${h.name}` : undefined, ...(pub?.url && { url: `${pub.url}/hook/${h.name}` }), ...(lastOf.has(h.name) && { last: lastOf.get(h.name) }), ...(refusedOf.has(h.name) && { refused: refusedOf.get(h.name) }), ...(hourLeft(h.name).length && { hour: hourSaid(h.name) }) })) }
}
// a new hook and its secret (shown once here; hookSecret again)
// signed: X-Laki-Signature only, its timestamp and once within REPLAY_MS (an 'Anything else' hook's, unless signed: false,
// the old X-Laki-Key alone; Settings › Webhooks turns it on or off later, through inHooks)
export function hookAdd(o: { name: string; kind?: string; project?: string; signed?: boolean }) {
  const name = String(o.name ?? '').trim().toLowerCase()
  if (!NAME.test(name)) throw new Error('a name of letters, digits and -, 40 at most')
  if (hooks().some(h => h.name === name)) throw new Error(`a webhook ${name} is there already`)
  const kind = o.kind === 'github' || o.kind === 'linear' ? o.kind : 'key'
  if (o.signed === true && kind !== 'key') throw new Error("signed is an X-Laki-Key hook's: GitHub's and Linear's are signed already")
  const sign = kind === 'key' && o.signed !== false
  if (o.project) findProject(o.project)
  const secret = randomBytes(24).toString('hex')
  mkdirSync(secretsDir(), { recursive: true, mode: 0o700 }) // its file when the Keychain is off or fails
  keySave(hookKey(name), join(secretsDir(), name), secret) // read back at once (keyRead), wrapped first where it can be
  state.settings = { ...state.settings, inHooks: [...hooks(), { name, kind, ...(o.project && { project: o.project }), ...(sign && { signed: true }) }] }
  save()
  hookServe()
  changed()
  return { name, secret }
}
export const hookSecret = (o: { name: string }) => ({ secret: secretOf(String(o.name)) ?? '' })
export function hookRm(o: { name: string }) {
  const name = String(o.name ?? '').trim().toLowerCase() // as hookAdd keeps it
  state.settings = { ...state.settings, inHooks: hooks().filter(h => h.name !== name) }
  if (NAME.test(name)) keyWrite(hookKey(name), join(secretsDir(), name), '') // the Keychain's item and the file
  fails.delete(name), lastOf.delete(name), refusedOf.delete(name), hourOf.delete(name)
  if (!hooks().length) delete state.hookPub, hookStop()
  save()
  changed()
}
// on: its public address (cloudflared's quick tunnel changes on each start; tailscale funnel keeps the machine's name).
// A key hook that isn't signed takes its secret in every request, and a copy within 10 minutes is told apart only if the
// sender says X-Laki-Id: not on the internet unless asked again with unsigned (Settings asks you first)
export async function hookExpose(o: { on: boolean; via?: string; unsigned?: boolean }) {
  const open = o.on && !o.unsigned ? hooks().filter(h => h.kind === 'key' && !h.signed).map(h => h.name) : []
  if (open.length) throw new Error(`${open.join(', ')} ${open.length > 1 ? 'take' : 'takes'} X-Laki-Key alone, its secret in every request: turn on Signed only first, or expose anyway (unsigned)`)
  clearTimeout(pubTimer)
  pub?.stop()
  pub = undefined
  if (state.hookPub) delete state.hookPub, save()
  pubTries = 0
  changed()
  if (!o.on) return hookList()
  if (!port) throw new Error('add a webhook first')
  const via = o.via === 'tailscale' ? 'tailscale' : 'cloudflared'
  const p: Pub = { via, stop: () => {}, ...(o.unsigned && { unsigned: true as const }) }
  pub = p
  try {
    await publish(p)
  } catch (e) {
    if (pub === p) p.stop(), (pub = undefined), changed() // it never came up: nothing shown as exposed
    throw e
  }
  return hookList()
}
// its tunnel up: kept (state.hookPub), so a restart or its end by itself brings it back (R185)
async function publish(p: Pub) {
  const { cf, url } = await hookPublish(port, p.via, why => {
    if (pub !== p) return
    if (p.upAt && Date.now() - p.upAt > 60_000) pubTries = 0
    const was = !!p.url
    p.url = undefined
    if (was) exposeAgain(why)
  })
  p.stop = cf.stop
  const at = await url
  if (pub !== p || !at) return cf.stop() // turned off, or exposed another way, meanwhile
  Object.assign(p, { url: at, upAt: Date.now(), down: undefined, downAt: undefined })
  const last = state.hookPub?.url
  state.hookPub = { via: p.via, ...(p.unsigned && { unsigned: true as const }), url: at, port, at: Date.now() }
  save(), changed()
  if (last && last !== at) moved(at)
}
// R185: exposed again as you left it, AGAIN apart, then once a minute; never in safe mode, nor where your organization
// turned public addresses off. An unsigned key hook added since is refused at its door (signed only) unless you exposed
// it so
let pubTimer: NodeJS.Timeout | undefined
let pubTries = 0
function exposeAgain(why: string, wait = AGAIN[Math.min(pubTries++, AGAIN.length - 1)]) {
  const want = state.hookPub
  if (!want || !port) return
  if (pubTries <= AGAIN.length) log(`webhooks' public address: ${why}; exposing them again`) // then quiet: down says why
  const p: Pub = { via: want.via, stop: () => {}, down: why, downAt: pub?.downAt ?? Date.now(), ...(want.unsigned && { unsigned: true as const }) }
  pub?.stop()
  pub = p
  changed()
  clearTimeout(pubTimer)
  pubTimer = setTimeout(() => {
    if (pub !== p) return
    if (safeOn()) return exposeAgain('safe mode', 60_000)
    publish(p).catch(e => pub === p && (p.stop(), exposeAgain(firstLine(e))))
  }, wait)
  pubTimer.unref()
}
// a quick tunnel's new address: said once, with what to give the senders
function moved(url: string) {
  const its = hooks().map(h => `${url}/hook/${h.name}`)
  log(`webhooks' public address changed: ${url}`)
  try {
    void Promise.resolve(alertShow({ title: 'Your webhooks have a new address', text: `${hooks().map(h => h.name).join(', ')}: what sends to ${its.length === 1 ? 'it' : 'them'} needs the new one, now on ${url}. A tailscale funnel keeps its address.`, choices: ['Show to copy'], notify: true }, 'notice', 'Laki')).then(a => {
      if (a && 'choice' in a && a.choice === 'Show to copy') popupShow({ title: 'Your webhooks have a new address', body: `\`\`\`text\n${its.join('\n')}\n\`\`\`` })
    }, () => {})
  } catch (e) {
    log(`its notice: ${firstLine(e)}`)
  }
}
// health.ts: wanted, and not reachable for five minutes
export const hooksDown = (now = Date.now()) => (state.hookPub && pub?.downAt && now - pub.downAt > 5 * 60_000 ? (pub.down ?? 'its tunnel ended') : undefined)

export function inboundStart() {
  register('issueTick', Number(process.env.LAKI_ISSUE_TICK_MS) || 60000, () => issueTick(), { idle: 'slow' }) // tests' faster
  hookServe()
}
