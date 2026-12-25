// R173: a scheduled run looked at five minutes after it was handed over (shared/runStart.ts): did a turn begin, does it
// wait and for what, was it skipped for a reason that still holds. A start that was lost, or skipped over something that's
// over by now, is made again once: written first, then done, so a restart in between never makes a third. Only when the
// first try left nothing outside, and through the doors every start has. Not begun then either: one notice.
// A bot's ask is kept by bots.ts till it begins (R103), so it's queued, never lost
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { now as clock } from '../shared/clock.ts'
import { leftNothing, type RunSkip, skipOn, skipTime, SKIP_KINDS, START_CHECK, startOf, type StartFacts } from '../shared/runStart.ts'
import { BUSY } from '../shared/screens.ts'
import type { ScheduleRun, Tab } from '../shared/types.ts'
import { alertShow } from './alerts.ts'
import { capOver } from './cap.ts'
import { addTab, broadcast, changed, checks, ghCount, log, prOf, rtOf, run, send, sessions, settingUp, state, tabStatus, tracked, turnStarts } from './core.ts'
import { botActsSince } from './botActs.ts'
import { stepsSince } from './botSteps.ts'
import { botChat } from './bots.ts'
import { repoOf } from './inbound.ts'
import { safeOn } from './safe.ts'
import { askBotRun, botHooks, runPrompt, runSchedule, startPerm, unsent } from './schedule.ts'
import { save } from './stateSave.ts'

const CHECK = Number(process.env.LAKI_START_CHECK_MS) || START_CHECK
export function startSent(r: ScheduleRun) {
  r.start = { sentAt: clock(), is: 'delivered', next: clock() + CHECK }
  began(r) // while its workspace was made
}
// its turn as its agent's hooks have it now: one going on with the run's message taken is the run's. Its status alone says
// nothing: Laki sets it as it types
function began(r: ScheduleRun) {
  const tab = r.tab && !over(r) && !unsent(r) ? state.tabs.find(t => t.id === r.tab) : undefined
  const at = tab && (rtOf(tab.id).turnFrom ?? (BUSY[tab.preset ?? '']?.test(sessions.get(tab.id)?.screenText(15) ?? '') ? clock() : undefined)) // or its screen's working line
  if (at !== undefined) startBegan(r, Math.max(at, r.start!.again?.at ?? r.start!.sentAt))
}
// the agents that say a turn began (claude's and cursor's UserPromptSubmit, an ACP one's): one of theirs with none has none
const SAYS_START = ['claude', 'cursor', 'acp']
const over = (r: ScheduleRun) => r.endedAt !== undefined || (r.state !== undefined && r.state !== 'running')
// a turn in its tab, or its bot's, that began after the hand-over
export function startBegan(r: ScheduleRun, at = clock()) {
  if (!r.start || r.start.beganAt !== undefined && r.start.beganAt >= (r.start.again?.at ?? 0)) return
  const { why: _, next: _n, ...s } = r.start
  r.start = { ...s, beganAt: at, is: 'working' }
  save()
}
function factsOf(r: ScheduleRun): StartFacts {
  if (r.bot) {
    const b = state.bots?.find(x => x.id === r.bot)
    return { there: !!b, known: true, queued: r.askAt === undefined, hold: r.askAt === undefined ? (botHooks.may?.(r.bot) ?? botHooks.held?.(r.bot, { run: r.id }) ?? 'it goes as its bot’s chat is free') : undefined }
  }
  const tab = state.tabs.find(t => t.id === r.tab)
  if (!tab) return { there: false, known: true }
  const st = tabStatus(tab.id)
  const queued = unsent(r) || !!tab.queue?.length
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const hold = st === 'waiting' ? 'its agent asks you first' : ws && settingUp(ws) ? 'its workspace’s setup script runs' /* its agent starts after it, its words with it */ : queued ? (r.ws && capOver(r.ws) ? 'a spend cap' : tab.queueHeld ? 'its queue is held' : st === 'running' ? `behind ${tab.name}’s turn` : 'its message waits in the queue') : undefined
  return { there: true, known: SAYS_START.includes(tab.preset ?? ''), queued, hold }
}
const looking = new Set<string>()
// schedule.ts' tick (safe mode has none)
export function startTick() {
  if (safeOn()) return
  const now = clock() // not the tick's own: the hand-over is by the clock
  for (const r of state.runs ?? []) {
    const s = r.start
    if (s && over(r) && s.is !== 'finished' && s.is !== 'skipped' && s.is !== 'lost') {
      const { next: _, why: _w, ...rest } = s
      r.start = { ...rest, is: 'finished' }
      save()
      continue
    }
    if (s && (s.is === 'queued' || s.is === 'delivered')) began(r) // each tick: an agent whose start is known by its hooks' state alone
    if (!r.start?.next || r.start.next > now || looking.has(r.id)) continue
    if (r.start.is === 'skipped') {
      looking.add(r.id)
      void skipLook(r, now).catch(e => log(`scheduled run ${r.id}: its skip not checked: ${(e as Error).message}`)).finally(() => looking.delete(r.id))
      continue
    }
    const { why: _, next: _n, ...rest } = r.start
    r.start = { ...rest, ...startOf(rest, over(r), factsOf(r), now, CHECK) }
    if (r.start.is === 'lost') lost(r)
    save()
    changed()
  }
}
const scheduleOf = (r: ScheduleRun) => state.schedules?.find(s => s.id === r.schedule && !s.archived)

// ---------- lost: no turn began in its tab
function lost(r: ScheduleRun) {
  const s = scheduleOf(r)
  const tab = state.tabs.find(t => t.id === r.tab)
  log(`scheduled run ${r.id}: didn't start (${r.start!.why})`)
  if (!tab || r.asked) return // you closed it, or you started it: only shown
  if (r.start!.again) return notice(r)
  const text = s && runPrompt(s, r)
  if (!s || !text) return notice(r) // its event's words went with a restart: never without them
  again(r, 'no turn began in its tab')
  try {
    if (tabStatus(tab.id) === 'exited') r.tab = addTab(tab.workspace, { preset: s.preset, prompt: text, vars: true, model: s.model, effort: s.effort, perm: startPerm(s) }).id
    else send({ target: tab.id, text, whenIdle: tracked(tab) })
  } catch (e) {
    r.start = { ...r.start!, is: 'lost', why: (e as Error).message.slice(0, 200) }
    notice(r)
  }
}
// written, and only then done
function again(r: ScheduleRun, why: string) {
  const at = clock()
  const { beganAt: _, why: _w, ...s } = r.start!
  r.start = { ...s, is: 'delivered', again: { at, why }, next: at + CHECK }
  save()
  log(`scheduled run ${r.id}: started again, once: ${why}`)
}
function notice(r: ScheduleRun) {
  if (r.start!.told) return
  r.start!.told = true
  save()
  const s = scheduleOf(r)
  const text = `“${r.name}” didn’t start${r.start!.again ? ', twice' : ''}: ${r.start!.why ?? 'no turn began'}.${r.start!.skip ? '' : ' Nothing was changed.'}`
  const GO = 'Start now'
  try {
    void Promise.resolve(alertShow({ title: 'A scheduled task didn’t start', text, ...(r.ws && { to: r.ws }), ...(s && { choices: [GO, 'Leave it'] }) }, 'notice', 'Laki', undefined, [GO]))
      .then(a => { if (s && a && 'choice' in a && a.choice === GO) return runSchedule(s, clock(), { asked: true }) })
      .catch(e => log(`scheduled run ${r.id}: its notice: ${(e as Error).message}`)) // closed as the daemon stops
  } catch {
    broadcast({ ev: 'scheduled', run: r.id, ws: r.ws, tab: r.tab, state: 'failed', name: r.name, text }) // a full list, Recording mode: the app's own notification
  }
}

// ---------- skipped: its bot said this run isn't needed or must wait (laki_bot_tasks skip), and on what
export function botSkip(bot: string, o: { why?: unknown; on?: unknown }) {
  const r = state.runs?.find(x => x.bot === bot && x.state === 'running' && x.askAt !== undefined)
  if (!r?.start) throw new Error('no routine of yours runs now: skip is for its run')
  const why = String(o.why ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  if (!why) throw new Error('why')
  const on = o.on === undefined || o.on === null || o.on === '' ? undefined : skipOn(o.on)
  if (o.on && !on) throw new Error(`on: ${SKIP_KINDS.join(', ')} and which (release 1.2.0, pr 26, workspace <id>, check <id>, time 23:30)`)
  r.start = { ...r.start, skip: { why, ...(on && { on }), at: clock() } }
  save()
  return { skipped: r.name, note: on ? 'Laki checks that now, and once more in 5 minutes: over by then, this run starts again once.' : 'Said in its log. Name what it waits on (on) and Laki looks whether it still does.' }
}
// its turn over (schedule.ts botEnded): a skip isn't done
export function skipEnded(r: ScheduleRun) {
  const s = r.start
  if (!s?.skip || (s.again && s.skip.at < s.again.at)) return false
  delete r.state
  Object.assign(r, { skipped: true, endedAt: clock(), what: `skipped: ${s.skip.why}` })
  const { why: _, next: _n, ...rest } = s
  r.start = { ...rest, is: 'skipped', why: s.skip.why, ...(s.skip.on && !s.again && { next: clock() }) } // looked at on the next tick; a second skip stands
  save()
  changed()
  return true
}
async function skipLook(r: ScheduleRun, now: number) {
  const skip = r.start!.skip!
  const saw = await holds(r, skip.on!, skip.at, now)
  const s = r.start
  if (s?.is !== 'skipped' || s.again || !state.runs?.includes(r)) return
  const next = now - skip.at < CHECK ? skip.at + CHECK : undefined
  const set = (o: Partial<RunSkip>, at?: number, why?: string) => {
    r.start = { ...s, skip: { ...skip, ...o }, next: at, ...(why && { why }) }
    save()
    changed()
  }
  if (saw?.holds !== false) return set(saw ? { checked: 'holds', now: saw.now } : { checked: 'unknown', now: 'couldn’t check whether that’s still so' }, next)
  const t = scheduleOf(r)
  const b = state.bots?.find(x => x.id === r.bot)
  if (!t || !b || r.asked) return set({ checked: 'over', now: saw.now })
  const from = r.askAt ?? s.sentAt
  if (!leftNothing(stepsSince(botChat(b.id), from)) || botActsSince(b.id, from)) {
    set({ checked: 'over', now: `${saw.now}; not started again: its first try did something` })
    return notice(Object.assign(r, { start: { ...r.start!, why: `it was skipped (${skip.why}), and ${saw.now} now. Its first try did something, so Laki didn’t start it again` } }))
  }
  const shut = botHooks.may?.(b.id)
  if (shut) return set({ checked: 'over', now: `${saw.now}; it starts again once it may: ${shut}` }, now + 2 * CHECK)
  const text = runPrompt(t, r)
  if (!text) return set({ checked: 'over', now: saw.now })
  set({ checked: 'over', now: saw.now })
  again(r, `${skip.why}: ${saw.now} now`)
  delete r.skipped, delete r.endedAt, delete r.said, delete r.askAt
  r.what = `asked ${b.name}`
  r.state = 'running'
  save()
  changed()
  askBotRun(r, b, `[Laki] You skipped this run: “${skip.why}”. What Laki sees now: ${saw.now}. So here it is once more:\n\n${text}`)
}
// whether what it waits on still holds, from what Laki knows itself; undefined: can't tell
async function holds(r: ScheduleRun, on: NonNullable<RunSkip['on']>, from: number, now: number): Promise<{ holds: boolean; now: string } | undefined> {
  const its = state.workspaces.filter(w => w.project === r.project)
  const ws = () => its.find(w => w.id === on.ref || w.name === on.ref)
  if (on.kind === 'time') return (t => (t === undefined ? undefined : t > now ? { holds: true, now: `it’s not ${on.ref} yet` } : { holds: false, now: `it’s past ${on.ref}` }))(skipTime(on.ref, from))
  if (on.kind === 'pr') {
    const pr = its.map(w => prOf(w.id)).find(p => p?.number === Number(on.ref))
    return pr && (pr.state === 'OPEN' ? { holds: true, now: `PR #${on.ref} is open` } : { holds: false, now: `PR #${on.ref} is ${pr.state.toLowerCase()}` })
  }
  if (on.kind === 'workspace') {
    const w = ws()
    if (!w || w.archived) return { holds: false, now: `${on.ref} is ${w ? 'archived' : 'gone'}` }
    return state.tabs.some(t => t.workspace === w.id && t.kind === 'agent' && ['running', 'waiting'].includes(tabStatus(t.id))) ? { holds: true, now: `an agent works in ${on.ref}` } : { holds: false, now: `nothing works in ${on.ref}` }
  }
  if (on.kind === 'check') {
    const w = ws()
    if (!w) return
    return checks.get(w.id)?.status === 'checking' || prOf(w.id)?.checks === 'pending' ? { holds: true, now: `${on.ref}’s checks run` } : { holds: false, now: `${on.ref}’s checks are over` }
  }
  const p = state.projects.find(x => x.id === r.project)
  const repo = p && (releasesOf(p.host ? undefined : p.path) ?? (await repoOf(p, now).catch(() => undefined)))
  if (!repo) return
  for (const tag of [`v${on.ref}`, on.ref]) {
    const args = ['api', `repos/${repo}/releases/tags/${tag}`]
    ghCount(args)
    const e = await run('gh', args, { cwd: homedir(), timeout: 20_000 }).then(x => JSON.parse(String(x.stdout)) as { draft?: boolean }, (e: Error & { stderr?: unknown }) => e)
    if (!(e instanceof Error)) return e.draft === false ? { holds: false, now: `release ${on.ref} is published` } : { holds: true, now: `release ${on.ref} is a draft` }
    if (!/\b404\b|not found/i.test(`${e.message} ${String(e.stderr ?? '')}`)) return // offline, signed out
  }
  return { holds: true, now: `release ${on.ref} isn’t published` }
}
// where a project's releases go when it says so (electron-builder's build.publish: a repo of their own)
function releasesOf(path?: string) {
  try {
    const f = path && join(path, 'package.json')
    if (!f || !existsSync(f)) return
    const pub = [(JSON.parse(readFileSync(f, 'utf8')) as { build?: { publish?: unknown } }).build?.publish].flat().find(x => !!x && typeof x === 'object' && (x as { provider?: string }).provider === 'github') as { owner?: string; repo?: string } | undefined
    return pub && /^[\w.-]+\/[\w.-]+$/.test(`${pub.owner}/${pub.repo}`) ? `${pub.owner}/${pub.repo}` : undefined
  } catch {
    return undefined // not JSON: the project's own repo
  }
}
// main.ts, through schedule.ts runOutcomes
export const startWire = () => void turnStarts.add((tab: Tab) => { for (const r of state.runs ?? []) if (r.tab === tab.id && r.start && !over(r) && !unsent(r)) startBegan(r) })
