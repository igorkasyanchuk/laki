// A36: laki wait-on --until checks|merged|review|ws:<id>: an agent ends its turn and is woken by one message as that
// comes: its workspace's PR's checks done, its PR merged, a new review on it, another workspace's agents done. Kept on
// its tab (Tab.wakeOn, state.json), one at a time, WAKE_TTL at most: then a message that it didn't come. Nothing runs
// for it: each tick reads what Laki knows (the PR scans', the tabs' states), so a restart in between misses nothing; a
// PR closed without merging, or merged while its checks or review were waited for, ends it too. Your message to that
// tab, or the × on its strip, calls it off. A79: ws: takes several (a lead's workers): one message once all of them are done,
// or as one asks the user; shared:<key> (its own workspace's facts, laki shared) goes as that fact is set anew or removed. The message goes as Laki's own sends do (queue.ts: behind its turn, a
// queue, a held turn, a spend cap), and none in Safe mode: it waits till you leave it. What comes while the agent isn't
// running (it crashed, you quit it) is kept with it (came, R69), WAKE_TTL more at most, and told once as it's started again
import { createHash } from 'node:crypto'
import { fenced, untrusted } from '../shared/fence.ts'
import { HIDDEN, type PR, type Tab, type WakeOn, type Workspace, wsShown } from '../shared/types.ts'
import { agentTab, changed, checks, findWs, git, log, prOf, resolveTarget, rtOf, save, send, sessions, spawnTab, state, tabsOf, tracked, wsLog } from './core.ts'
import { inRig } from './dir.ts'
import { factOf, taskFact, taskIn } from './mailbox.ts'
import { riskGate } from './phone.ts'
import { scanPRs } from './pr.ts'
import { asleep } from './resources.ts'
import { hiddenNo } from './rpcGates.ts'
import { safeOn } from './safe.ts'

export const WAKE_TTL = Number(process.env.LAKI_WAKE_TTL_MS) || 86_400_000
const SCAN_MS = 60_000 // its PR looked at again while an agent waits on it, the background refresh off or not
const PR_UNTIL = ['checks', 'merged', 'review'] as const
const revOf = (pr: PR) => JSON.stringify([pr.approved ?? [], pr.changes ?? [], pr.commented?.at ?? 0])
// A142: what changed since a wait's rev; one kept by an older Laki has no comments' time, and is compared by what it had
function reviewed(pr: PR, rev: string | undefined) {
  const was = JSON.parse(rev ?? '[]') as unknown[]
  const now = JSON.parse(revOf(pr)) as unknown[]
  const talked = was.length > 2 && !!pr.commented && was[2] !== pr.commented.at
  const moved = JSON.stringify(now.slice(0, 2)) !== JSON.stringify(was.slice(0, 2)) && !!(pr.approved?.length || pr.changes?.length)
  return talked || moved ? { talked } : undefined
}
const NO_CHECKS = Math.min(600_000, WAKE_TTL / 4) // a PR with not one check this long after: it has none
// a message that couldn't go (its host offline for a moment): tried again after each of these, then given up, and logged
const RETRY_MS = (process.env.LAKI_WAKE_RETRY_MS ?? '15000,60000,180000').split(',').map(Number)
let fails = inRig() ? Number(process.env.LAKI_TEST_WAKE_FAILS) || 0 : 0 // a test's: so many of them fail first
const UNSEEN = new RegExp(HIDDEN.source, 'gu')
const name = (ws: Workspace) => JSON.stringify(wsShown(ws).replace(/\s+/g, ' ').slice(0, 80))

export type Came = { bad?: true /* F106: not what was waited for: a later message (later.ts) is kept, not sent */; said: string; more?: string; asks?: true /* ws: its agent asks the user */; of?: string /* whose words more is (unset: GitHub's) */ }
const WS_MAX = 8
const VALUE_MAX = 4000 // a fact's value in the message; the rest is a laki shared get away
// what came of it, by its PR as the last scan saw it (undefined: not yet); more: names from GitHub, as data
export function prCame(w: Pick<WakeOn, 'until' | 'head' | 'rev' | 'at'>, pr: PR | undefined, now = Date.now()): Came | undefined {
  if (!pr) return
  const n = `PR #${pr.number}`
  if (/merged/i.test(pr.state)) return { said: `${n} merged` }
  if (/closed/i.test(pr.state)) return { said: `${n} was closed without merging`, bad: true }
  if (w.until === 'review') return (r => r && { said: `${n} has a new review`, more: [r.talked && `comments by: ${pr.commented!.by}`, pr.approved?.length && `approved by: ${pr.approved.join(', ')}`, pr.changes?.length && `changes asked by: ${pr.changes.join(', ')}`].filter(Boolean).join('\n') })(reviewed(pr, w.rev))
  if (w.until !== 'checks' || (w.head && pr.head === w.head)) return // the checks of the push before
  if (pr.checks === 'pass') return { said: `${n}'s checks passed` }
  if (!pr.checks && now - w.at > NO_CHECKS) return { said: `${n} has no checks`, bad: true }
  if (pr.checks === 'cancelled') return { said: `${n}'s checks were cancelled`, bad: true }
  if (pr.checks === 'fail') return { said: `${n}'s checks failed`, bad: true, more: (pr.list ?? []).filter(c => c.state === 'fail').slice(0, 20).map(c => `failed: ${c.name}`).join('\n') }
}
// another workspace's agents: none at work, nothing queued, no check or held turn of theirs under way
function wsCame(id: string): Came | undefined {
  const ws = state.workspaces.find(x => x.id === id)
  if (!ws || ws.archived) return { said: ws ? `workspace ${name(ws)} was archived` : 'that workspace is gone', bad: true }
  const tabs = tabsOf(id).filter(tracked)
  const asks = tabs.find(t => rtOf(t.id).status === 'waiting')
  if (asks) return { said: `${asks.name} in ${name(ws)} asks the user something`, asks: true }
  if (checks.get(id)?.status === 'checking' || tabs.some(t => rtOf(t.id).status === 'running' || riskGate.held?.(t.id) || (t.queue?.length && !t.queueHeld))) return
  return { said: tabs.length ? `the agents in ${name(ws)} are done with their turn (laki screen ${id} --reply: the last answer)` : `no agent is left in ${name(ws)}` }
}
const idsOf = (until: string) => until.slice(3).split(',')
// A79: several: the one that asks the user, at once; else each, once none is at work
function allCame(ids: string[]): Came | undefined {
  const each = ids.map(wsCame)
  return each.find(c => c?.asks) ?? (each.every(c => c) ? { said: each.map(c => c!.said).join('; '), ...(each.some(c => c!.bad) && { bad: true as const }) } : undefined)
}
// A79: a shared fact as it was when the wait began (rev), and now
const factRev = (v?: string) => (v === undefined ? '' : createHash('sha256').update(v).digest('hex').slice(0, 16))
function factCame(w: Pick<WakeOn, 'until' | 'rev' | 'board'>, ws: Workspace): Came | undefined {
  const task = w.until.startsWith('task:') // A115
  const key = w.until.slice(task ? 5 : 7)
  let f: { value: string; by: string; ws?: string } | undefined
  try {
    f = task ? taskFact(w.board!, key) : factOf(ws, key)
  } catch (e) {
    if (task) return { said: `no more of the task's fact ${key}: ${(e as Error).message}`, bad: true }
    return void log(`wait on ${w.until}: ${(e as Error).message}`) // R148: the next tick looks again
  }
  if (factRev(f?.value) === w.rev) return
  const what = `the ${task ? "task's" : 'shared'} fact ${key}`
  if (!f) return { said: `${what} was removed` }
  const from = task && state.workspaces.find(x => x.id === f.ws)
  return { said: `${what} was set${f.by === 'you' ? ' by the user' : task ? ` by ${f.by}${from ? ` (${from.name || from.id})` : ''}` : ''}`, more: f.value.length > VALUE_MAX ? `${f.value.slice(0, VALUE_MAX)}\n[cut: laki shared get ${key}${task ? ' --task' : ''} has it all]` : f.value, of: 'Its value' }
}
export const came = (w: Pick<WakeOn, 'until' | 'head' | 'rev' | 'at' | 'board'>, ws: Workspace) => (w.until.startsWith('ws:') ? allCame(idsOf(w.until)) : /^(shared|task):/.test(w.until) ? factCame(w, ws) : prCame(w, prOf(ws.id)))
export const says = (w: Pick<WakeOn, 'until' | 'pr'>) => (w.until.startsWith('ws:') ? `workspace${w.until.includes(',') ? 's' : ''} ${idsOf(w.until).join(', ')}` : w.until.startsWith('shared:') ? `the shared fact ${w.until.slice(7)}` : w.until.startsWith('task:') ? `the task's fact ${w.until.slice(5)}` : `PR #${w.pr}${w.until === 'checks' ? "'s checks" : w.until === 'merged' ? ' to merge' : "'s review"}`)

// its workspace's Waiting on line, of a tab that still waits; none left (called off, woken, its tab closed): gone
function lineOf(ws: Workspace) {
  const w = tabsOf(ws.id).find(t => t.wakeOn)?.wakeOn
  if (w && ws.waitingOn?.wake) ws.waitingOn = { text: w.text, at: w.at, wake: true }
  else if (ws.waitingOn?.wake) delete ws.waitingOn
}
function over(tab: Tab) {
  delete tab.wakeOn
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (ws) lineOf(ws)
  save()
  changed()
}
const up = (tab: Tab) => asleep.has(tab.id) || (s => !!s && !s.exited)(sessions.get(tab.id))
// what to wait on, read: a PR as it is now (its head, its reviews), workspaces by their ids. F106: later.ts' too
export async function waitOf(ws: Workspace, what: unknown): Promise<WakeOn> {
  const until = String(what ?? '').trim()
  const w: WakeOn = { until, text: '', at: Date.now() }
  if (until.startsWith('ws:')) {
    const ids = new Set<string>()
    for (const ref of idsOf(until).map(x => x.trim().replace(/^ws:/, '')).filter(Boolean)) {
      const other = findWs(ref)
      hiddenNo(ws.id, other, ref) // Recording mode's
      if (other.archived) throw new Error(`no workspace ${ref}`)
      if (other.id === ws.id) throw new Error("ws: another workspace's: your own turn's end is up to you")
      if (!tabsOf(other.id).some(tracked)) throw new Error(`no agent in ${other.id}`)
      ids.add(other.id)
    }
    if (!ids.size || ids.size > WS_MAX) throw new Error(`ws: 1 to ${WS_MAX} workspaces, with commas`)
    w.until = `ws:${[...ids].join(',')}`
  } else if (until.startsWith('shared:')) {
    w.rev = factRev(factOf(ws, until.slice(7))?.value) // factOf refuses a key that can't be one
  } else if (until.startsWith('task:')) {
    w.board = taskIn(ws)
    taskFact(w.board, until.slice(5)) // refuses a key that can't be one
    w.rev = '' // there already: come at once (a fact it needs, not a change of one)
  } else {
    if (!(PR_UNTIL as readonly string[]).includes(until)) throw new Error('--until checks, merged, review, ws:<workspace>[,<workspace>…] shared:<key> or task:<key>')
    if (!prOf(ws.id)) await scanPRs(false, new Set([ws.id])).catch(() => {})
    const pr = prOf(ws.id)
    if (!pr) throw new Error('this workspace has no PR yet: open it first, then wait on it')
    w.pr = pr.number
    w.rev = revOf(pr)
    const head = until === 'checks' ? (await git(ws, 'rev-parse', '--verify', '--quiet', `refs/remotes/origin/${ws.branch}`).catch(() => '')).trim() : ''
    if (head && pr.head && pr.head !== head) w.head = pr.head // pushed since the last scan: those checks say nothing of it
  }
  return w
}
// their PRs looked at again while someone waits on them, each once a SCAN_MS, the background refresh off or not
const scanned = new Map<string, number>()
export function waitScan(on: { ws: string; since: number }[], now: number) {
  const look = new Set(on.filter(x => now - (scanned.get(x.ws) ?? x.since) >= SCAN_MS).map(x => x.ws))
  for (const id of look) scanned.set(id, now)
  if (look.size) void scanPRs(false, look).catch(e => log(`wait-on: its PR's scan: ${(e as Error).message}`))
}
// wakeOn { until, text? }: an agent's, for its own tab; { tab, off }: its strip's ×, or the agent's own laki wait-on
// --done; { tab, start }: its strip's Start and tell it (what it waited on came while it was stopped)
export async function wakeOn(p: { tab?: unknown; until?: unknown; text?: unknown; off?: unknown; start?: unknown; from?: unknown }): Promise<{ until?: string; on?: string; till?: number; met?: string; off?: true }> {
  const me = agentTab(p.from)
  if (me && p.tab !== undefined && p.tab !== me.id) throw new Error('only for your own tab')
  const tab = me ?? (p.tab !== undefined ? resolveTarget(String(p.tab)) : undefined)
  if (!tab || !tracked(tab)) throw new Error("laki wait-on --until: in an agent's tab")
  if (p.off === true) {
    if (tab.wakeOn) over(tab)
    return { off: true }
  }
  if (p.start === true) {
    if (me) throw new Error('you run already')
    if (!tab.wakeOn?.came) throw new Error('nothing to tell it')
    if (!up(tab)) spawnTab(tab, { resume: true }), changed()
    wakeTick()
    return {}
  }
  if (!me) throw new Error("laki wait-on --until: an agent's own, from its tab") // its words come back to it as Laki's
  const ws = findWs(tab.workspace)
  const w = await waitOf(ws, p.until)
  const already = came(w, ws)
  if (already) return { met: already.said }
  const said = typeof p.text === 'string' ? p.text.replace(/\s+/g, ' ').replace(UNSEEN, '').trim().slice(0, 120) : '' // S49: nothing in it you wouldn't see on its strip
  w.text = said || says(w)
  tab.wakeOn = w
  ws.waitingOn = { text: w.text, at: w.at, wake: true }
  save()
  changed()
  wsLog(ws, `${tab.name} waits on ${says(w)}`)
  return { until: w.until, on: w.text, till: w.at + WAKE_TTL }
}
// your own message to it (rpcGates.ts): you go on with it, so nothing wakes it
export function wakeOff(id: string) {
  const tab = state.tabs.find(t => t.id === id)
  if (tab?.wakeOn) wsLog({ id: tab.workspace }, `${tab.name} waits no more on ${says(tab.wakeOn)}: you wrote to it`), over(tab)
}

// what came of a wait whose message couldn't go yet: how often it was tried, when next (memory only: after a restart
// it's read and tried anew)
const tries = new WeakMap<WakeOn, { c?: Came; n: number; at: number }>()
// main.ts, every few seconds
export function wakeTick(now = Date.now()) {
  if (safeOn()) return
  for (const ws of state.workspaces) if (ws.waitingOn?.wake && !tabsOf(ws.id).some(t => t.wakeOn)) lineOf(ws), save(), changed() // its tab was closed
  const look: { ws: string; since: number }[] = []
  for (const tab of state.tabs) {
    const w = tab.wakeOn
    const ws = w && state.workspaces.find(x => x.id === tab.workspace)
    if (!w) continue
    if (!ws || ws.archived) {
      over(tab)
      continue
    }
    const again = tries.get(w)
    if (again && now < again.at) continue
    const c = w.came ?? (again ? again.c : came(w, ws))
    const late = !c && now - w.at > WAKE_TTL
    if (!c && !late && !again) {
      if (w.pr !== undefined) look.push({ ws: ws.id, since: w.at })
      continue
    }
    if (!up(tab)) {
      if (c && now - (w.came?.at ?? now) <= WAKE_TTL) {
        if (!w.came) (w.came = { ...c, at: now }), save(), changed(), wsLog(ws, `${tab.name} isn't running: told that ${c.said} once it's started`)
        continue
      }
      over(tab)
      wsLog(ws, `${tab.name} isn't running: not woken for ${says(w)}`)
      continue
    }
    if (w.came && rtOf(tab.id).status === 'idle') rtOf(tab.id).status = 'running' // just started: told once its screen is quiet, as what's queued for one that wakes
    // its own note, as data under Laki's words (S49): what it wrote, or was made to write, never reads as Laki's
    const note = w.text === says(w) ? '' : `\n${untrusted('Your note from when you began to wait')}\n${fenced(w.text)}`
    try {
      if (fails-- > 0) throw new Error('its host is offline')
      send({ target: tab.id, whenIdle: true, text: c ? `[Laki] ${c.said}: what you waited on. Go on.${note}${c.more ? `\n${untrusted(c.of ?? 'Names from GitHub')}\n${fenced(c.more)}` : ''}` : `[Laki] Timed out waiting for ${says(w)}: nothing in ${Math.round(WAKE_TTL / 3_600_000)} hours.${note}` })
      over(tab) // only now: a send that failed is tried again
      wsLog(ws, `${tab.name} woken: ${c ? c.said : `timed out waiting for ${says(w)}`}`)
    } catch (e) {
      const n = again?.n ?? 0
      log(`wait-on ${tab.id}: ${(e as Error).message}${n < RETRY_MS.length ? `, tried again in ${Math.round(RETRY_MS[n] / 1000)} s` : ''}`)
      if (n < RETRY_MS.length) {
        tries.set(w, { c, n: n + 1, at: now + RETRY_MS[n] })
        continue
      }
      over(tab)
      wsLog(ws, `${tab.name} not woken for ${says(w)}: its message couldn't go (${(e as Error).message}), ${n + 1} tries`)
    }
  }
  waitScan(look, now)
}
