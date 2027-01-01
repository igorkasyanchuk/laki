// prompts for later: the board's to-dos, the calendar's reminders and scheduled tasks. core.ts imports it, and its users import it directly.

import { netFail } from '../shared/netFail.ts'
import { againstErr } from '../shared/botDone.ts'
import { providerDown } from './aiRetry.ts'
import { skipEnded, startBegan, startSent, startTick, startWire } from './runCheck.ts'
import { startDone, startLeft, startMark, type StartMark, startsLeft } from './scheduleCut.ts'
import { permClamp, runPerm } from './agentWaits.ts'
import { TIDY_ACTION } from '../shared/memoryTidy.ts'
import { now as clock } from '../shared/clock.ts' // the rig's LAKI_NOW, Date.now() otherwise
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { CODEX_HOOKS, hookFiles, hookMap, type HookRow } from '../shared/hookMap.ts'
import { wsDir } from './sparse.ts'
import { PERM_ASKS, withinCeiling, aiOn, type AwayKept, flowsOn, HIDDEN, HOME_ACCOUNT, isAgent, type MemoryFrom, LIMIT_AGENTS, type OnlyIf, type Project, type TaskEvent, type TaskEventIn, type TaskMarks, type TaskTrigger, type Pending, type PendingView, type Reminder, REMINDERS_MAX, type RunState, type Schedule, type ScheduleRun, type Tab, type TaskAfter, type Todo, USAGE_AT, type UsageWindow, resetOf, type Workspace } from '../shared/types.ts'
import { nextRun, parseAfter, parseAt, parseWhen, partsOf, stamp, whenOf, wsTitle, zoneOf } from '../shared/when.ts'
import { type Block as FlowBlock, FLOW_ENDED, inputVals } from '../shared/workflow.ts'
import { accountFor, usageWho } from './accounts.ts'
import { alertShow, lockedNotice } from './alerts.ts'
import { capOver, dayOver } from './cap.ts'
import { keysLocked, onKeys, wrapping } from './keychain.ts'
import { agentTab, adopted, runHooks, addTab, askless, startsAskless, branches, broadcast, modelCheck, resolveTarget, byTab, cfgWait, changed, clients, closeTab, findProject, findWs, firstLine, ghCount, git, log, modeNow, SAFE_GIT, onGitHub, presetNamed, presetOf, prOf, projectArchived, run, save, saveFlush, send, varsIn, slug, state, tabStatus, tabsOf, tail, tracked, turnEnds, turnStarts, turnWaits, wsArchive, wsLog, wsNew } from './core.ts'
import { stopTurn } from './stopWhy.ts'
import { keptEnv, secretLabel } from '../shared/env.ts'
import { backTo, MOST, type Review, reviewWords } from './eventLists.ts'
import { fenced, fillAway, fillEvent, plain, untrusted } from '../shared/fence.ts'
import { quotaLow } from './pr.ts'
import { repoOf } from './inbound.ts'
import { ghRun } from './ghAccount.ts'
import { redact, redactDeep } from './share.ts'
import { outboxAdd, outboxAgain, outboxKind, outboxRow, outEnds } from './outbox.ts'
import { lastKept } from './reply.ts'
import { namedIn } from './namedIn.ts'
import { lowBattery } from './battery.ts'
import { dir } from './dir.ts'
import { usage } from './usage.ts'
import { goalCost, meterRead, meterView, statusLimits } from './meters.ts'
import { wsStat } from './files.ts'
import { awake } from './flowSleep.ts'
import { flowPhone, unheld } from './phone.ts'
import { isLive } from './resources.ts'
import { widgetEvent, widgetName, widgetUse, widgetUseCheck } from './widgets.ts'
import { safeOn, safeSeen } from './safe.ts'

// ---------- the board's to-dos (Board.tsx): prompts waiting for a workspace; starting one is wsNew, then todoRm

// images: pasted ones and attached files, imageSave's and fileSave's paths (only those: their paths go into the prompt),
// kept by imagesTidy while it waits. id: R79: the Board's Undo of a delete puts it back as it was (one taken: a new id)
export function todoAdd(o: { project: string; text: string; images?: string[]; id?: unknown }) {
  const p = findProject(o.project)
  const text = String(o.text ?? '').trim()
  const images = todoFiles(o.images)
  if (!text && !images.length) throw new Error('a to-do needs its text')
  const id = typeof o.id === 'string' && /^[\w-]{1,16}$/.test(o.id) && !state.todos!.some(t => t.id === o.id) ? o.id : randomUUID().slice(0, 8)
  const t: Todo = { id, project: p.id, text, at: clock(), ...(images.length && { images }) }
  state.todos!.push(t)
  save()
  changed()
  return t
}

const todoFiles = (l: unknown) => {
  const kept = [join(dir, 'images') + sep, join(dir, 'files') + sep]
  return (Array.isArray(l) ? l : []).filter((x): x is string => typeof x === 'string' && kept.some(k => resolve(x).startsWith(k)) && existsSync(x)).slice(0, 10)
}
// U186: one changed where it is: its id, place and age stay. was: the text the change began from, refused when it's another by now
export function todoSet(o: { id: string; text?: string; images?: string[]; project?: string; was?: string }) {
  const t = state.todos!.find(x => x.id === o.id)
  if (!t) throw new Error("that to-do is gone: it was started or deleted")
  if (o.was !== undefined && o.was !== t.text) throw new Error(`that to-do changed meanwhile: "${t.text.slice(0, 300)}"`)
  const project = o.project === undefined ? t.project : findProject(o.project).id
  const text = o.text === undefined ? t.text : String(o.text).trim()
  const images = o.images === undefined ? t.images ?? [] : todoFiles(o.images)
  if (!text && !images.length) throw new Error('a to-do needs its text')
  Object.assign(t, { project, text })
  if (images.length) t.images = images
  else delete t.images
  save()
  changed()
  return t
}

export function todoRm(o: { id: string }) {
  state.todos = state.todos!.filter(t => t.id !== o.id)
  save()
  changed()
}

// ---------- the calendar's reminders (Calendar.tsx): a note for a moment, from the app, Laki AI, an agent or
// the CLI; reminderTick rings each once as it's due, while a client is on (one due while the app was closed rings as it opens)

export const REMINDERS_DONE = 92 * 86400000 // a done one is in the view (the Calendar) this long after its time
const reminderOf = (id: string) => {
  const r = state.reminders!.find(x => x.id === id)
  if (!r) throw new Error(`no reminder ${id}`)
  return r
}
const calendarOn = () => {
  if (state.settings?.calendar === false) throw new Error('turn Calendar on first: Settings › General › Pages')
}
const reminderText = (t: unknown) => {
  const text = typeof t === 'string' ? t.trim() : ''
  if (!text) throw new Error('a reminder needs its text')
  return text.slice(0, 2000)
}
const reminderAt = (at: unknown) => {
  const r = parseAt(at as string | number)
  if (typeof r !== 'number') throw new Error(r.error)
  return r
}
// at's words, or every's: one moment, or a rule that repeats (every weekday at 9am: its next time and the words)
const reminderWhen = (at: unknown, every?: unknown): { at: number; every?: string } => {
  if (typeof every === 'string' && every.trim()) {
    const w = whenOf(every)
    if ('error' in w) throw new Error(w.error)
    if (!w.every) throw new Error(`${every.trim()} doesn't repeat: say every… (every weekday at 9am)`)
    return { at: at === undefined || at === '' ? w.at : reminderAt(at), every: w.every.slice(0, 200) }
  }
  if (typeof at === 'string' && !/^\d+$/.test(at)) {
    const w = whenOf(at)
    if ('error' in w) throw new Error(w.error)
    return { at: w.at, ...(w.every && { every: w.every.slice(0, 200) }) }
  }
  return { at: reminderAt(typeof at === 'string' ? Number(at) : at) }
}

export function reminderAdd(o: { at?: number | string; every?: string; text: string; ws?: string; project?: string; by?: string; tab?: string; important?: boolean }) {
  calendarOn()
  const text = reminderText(o.text)
  const { at, every } = reminderWhen(o.at, o.every)
  const ws = o.ws ? findWs(o.ws) : undefined
  const project = ws?.project ?? (o.project ? findProject(o.project).id : undefined)
  const by = (typeof o.by === 'string' && o.by.trim().slice(0, 80)) || byTab(o.tab) // said, else the tab it came from
  const r: Reminder = { id: randomUUID().slice(0, 8), at, text, made: clock(), ...(every && { every }), ...(ws && { ws: ws.id }), ...(project && { project }), ...(by && { by }), ...(o.important === true && { important: true }) }
  const all = [...state.reminders!, r]
  // ponytail: past REMINDERS_MAX the oldest rung (or done) ones go; a list, not a database. W39: never one still to ring
  while (all.length > REMINDERS_MAX) {
    const i = all.findIndex(x => x !== r && (x.fired || x.done))
    if (i < 0) throw new Error(`${REMINDERS_MAX} reminders are still to ring: delete one first`)
    all.splice(i, 1)
  }
  state.reminders = all.sort((a, b) => a.at - b.at)
  save()
  changed()
  return r
}

// text, at (moved: it rings again; words that repeat make it repeat, others make it once), every ('' or null: once,
// at its next time), done, ws ('' none)
export function reminderSet(o: { id: string; text?: string; at?: number | string; every?: string | null; done?: boolean; ws?: string; important?: boolean }) {
  calendarOn()
  const r = reminderOf(o.id)
  if (o.text !== undefined) r.text = reminderText(o.text)
  if (o.at !== undefined || o.every !== undefined) {
    const w = o.every ? reminderWhen(o.at, o.every) : o.at !== undefined ? reminderWhen(o.at) : { at: r.at }
    r.at = w.at
    if (w.every) r.every = w.every
    else delete r.every
    if (r.at > clock()) delete r.fired
  }
  if (o.done !== undefined) r.done = !!o.done || undefined
  if (o.important !== undefined) r.important = o.important === true || undefined
  if (o.ws !== undefined) {
    const ws = o.ws ? findWs(o.ws) : undefined
    r.ws = ws?.id
    r.project = ws?.project
  }
  state.reminders!.sort((a, b) => a.at - b.at)
  save()
  changed()
  return r
}

export function reminderRm(o: { id: string }) {
  calendarOn()
  reminderOf(o.id)
  state.reminders = state.reminders!.filter(x => x.id !== o.id)
  save()
  changed()
}

// every 30 s (now: tests move the clock): the due ones not rung yet, rung once as a `reminder` event (App: a notification
// and a toast); with nobody to hear it, it waits
export function reminderTick(now = clock()) {
  if (state.settings?.calendar === false || !clients.size) return []
  const due = state.reminders!.filter(r => !r.fired && !r.done && r.at <= now)
  for (const r of due) {
    broadcast({ ev: 'reminder', reminder: r.id, text: r.text, at: r.at, ws: r.ws, ...(r.important && { important: true }) }) // not id: that would make it a reply
    // a repeating one: its next time after now (the ones missed while nobody heard ring as this one)
    const rule = r.every ? parseWhen(r.every, now) : undefined
    const next = rule && !('error' in rule) ? nextRun(rule, Math.max(now, r.at)) : undefined
    if (next) r.at = next
    else r.fired = true
  }
  if (due.length) state.reminders!.sort((a, b) => a.at - b.at)
  if (due.length) save(), changed()
  return due
}

// ---------- scheduled tasks: a prompt to an agent at the times a line of English says (shared/when.ts)

const RUNS_KEPT = 200
export const RUNS_SHOWN = 50
// a run this late (the Mac asleep, Laki not running) is missed: logged, or run once it's noticed (T2: missed catchup)
export const MISSED_AFTER = 30 * 60e3

const findSchedule = (id: string) => {
  const s = state.schedules?.find(x => x.id === id)
  if (!s) throw new Error(`no scheduled task ${id}`)
  return s
}

type Nulls<T> = { [K in keyof T]?: T[K] | null } // the page's: null clears a field, as ''
type ScheduleIn = Nulls<Pick<Schedule, 'id' | 'askBot' | 'reportTo' | 'madeBy' | 'name' | 'project' | 'preset' | 'ws' | 'prompt' | 'when' | 'on' | 'workflow' | 'source' | 'widget' | 'action' | 'base' | 'noSetup' | 'group' | 'fresh' | 'notify' | 'missed' | 'onLowBattery' | 'catchUntil' | 'onlyIf' | 'trigger' | 'keep' | 'emptyGone' | 'maxMinutes' | 'maxUsd' | 'after' | 'keepTabs' | 'noSecrets' | 'important' | 'tz' | 'check' | 'openPr' | 'model' | 'effort' | 'perm'>>
const SCHEDULE_IN = ['askBot', 'reportTo', 'madeBy', 'name', 'project', 'preset', 'ws', 'prompt', 'when', 'on', 'workflow', 'source', 'widget', 'action', 'base', 'noSetup', 'group', 'fresh', 'notify', 'missed', 'onLowBattery', 'catchUntil', 'onlyIf', 'trigger', 'keep', 'emptyGone', 'maxMinutes', 'maxUsd', 'after', 'keepTabs', 'noSecrets', 'important', 'tz', 'check', 'openPr', 'model', 'effort', 'perm'] as const
// workflows' files changed (workflow.ts' flowSave, flowRm: yours, Laki AI's, an agent's): the page reads them again;
// heard: an event one heard, or a skip it counted (the Workflows page's, not every list's)
export const flowFiles = { at: 0, heard: 0 }
// workflows (workflow.ts, which imports this file, fills it in): a scheduled task's run of one
export const flowHooks: { start?: (o: { workflow: string; source?: 'yours' | 'project'; project: string; task: string; trigger: string }) => Promise<{ id: string; ws?: string; status: string }>; find?: (o: { id: string; source?: 'yours' | 'project'; project: string }) => { name: string; source: 'yours' | 'project' | 'builtin'; where: string; blocks: FlowBlock[] }; waitKey?: (id: string) => string | undefined; answer?: (o: { id: string; n: number }) => Promise<unknown>; holdKey?: (id: string) => string | undefined /* a run parked at a breakpoint or a step: where and since when */; hold?: (o: { id: string; n: number }) => unknown /* its push's tap: 1 Continue, 2 Step, 3 Stop */ } = {} // what a client sets: the daemon works out the rest

// a task's group (the page's collapsible heads): a name, 60 characters at most; '' or none: no group
const groupSet = (s: Schedule, g: unknown) => {
  const name = typeof g === 'string' ? g.trim().slice(0, 60) : ''
  if (name) s.group = name
  else delete s.group
}
// Archive: out of the list and never run, kept to restore (the page's Archived; Delete permanently is there). Restored,
// it's as it was: on ones run at their next time
function archiveSet(s: Schedule, on: boolean) {
  if (on) (s.archived ??= clock()), (s.next = undefined), delete s.starting
  else if (s.archived) delete s.archived, (s.next = s.on ? nextRun(s.rule, clock()) : undefined)
}
// Bots (bots.ts, wired by main.ts): a task's bot (askBot, a name or an id; '' or none: no bot), only while Bots are on;
// why one can't run now (botMay: Bots off, it's off, its spend a day), its ask (waits for its chat), its Stop, a
// report's line for it (false: it's gone or off)
// W7: say, a line of the bot's own in its chat (its routine's events past their most a day)
type BotAsks = { chat: string; id: string; text: string }
export const botHooks: { locked?: (id: string, names: string[]) => string[] /* W119: botVault.ts vaultLocked */; held?: (id: string, o: { run?: string; schedule?: string }) => string | undefined /* A131: a run that waits for its bot's spend or plan: why, till when */; may?: (id: string) => string | undefined; ask?: (id: string, text: string, began: () => void, o?: { origin?: string; memo?: MemoryFrom }, keep?: { run: string }) => Promise<{ text?: string; against?: string; cost?: number; asks?: BotAsks }>; picks?: (run: string, asks: BotAsks) => void /* W114: its question answered: botRunEnded */; stop?: (id: string, run: string) => void; waits?: (id: string) => boolean /* W113: its turn waits for your answer */; report?: (id: string, what: string, quoted?: string) => boolean; say?: (id: string, text: string) => void; tick?: (now: number) => void; tidy?: (id: string) => Promise<string> /* W5: Tidy memory's run (botWork.ts botTidy) */ } = {}
function botOf(s: { askBot?: string | null }) {
  if (!s.askBot) return void delete (s as Schedule).askBot
  if (state.settings?.bots !== true) throw new Error('Bots are off: Settings › General › Pages')
  const k = String(s.askBot).toLowerCase()
  const b = state.bots?.find(x => x.id === s.askBot) ?? state.bots?.find(x => x.name.toLowerCase() === k)
  if (!b) throw new Error(`no bot ${s.askBot}`)
  s.askBot = b.id
  return b
}
// a task the user alone makes or changes (main.ts: an agent's or a bot's scheduleSet with it refused): one that asks a
// bot or reports to one, given or as it is
export const botTask = (p: { id?: unknown; askBot?: unknown; reportTo?: unknown }) => {
  const old = typeof p.id === 'string' ? state.schedules?.find(x => x.id === p.id) : undefined
  return !!p.askBot || String(p.reportTo ?? '').startsWith('bot:') || !!old?.askBot || !!old?.reportTo?.startsWith('bot:')
}
export function scheduleSet(o: ScheduleIn & { archived?: boolean; dependents?: 'off'; fromBot?: string | null /* S77: the bot whose call this is (main.ts' word, nobody else's); null: yours, naming its agent: no bot's any more */ }): Schedule {
  const old = o.id ? findSchedule(o.id) : undefined
  if (o.archived !== undefined && typeof o.archived !== 'boolean') throw new Error('archived? true or false')
  if (o.archived && !old) throw new Error('archive which task? (its id)')
  if (o.archived && !old!.archived) orphans(old!, 'archived', o.dependents) // T9: the tasks waiting on it: asked first, then off
  const given = Object.fromEntries(SCHEDULE_IN.filter(k => o[k] !== undefined).map(k => [k, o[k]]))
  if (old && Object.keys(given).every(k => k === 'group' || (k === 'on' && given.on === false))) {
    // off, a group and archive take no checks: a task whose workspace or preset is gone can still be stopped or moved
    if (given.on === false) Object.assign(old, { on: false, next: undefined }), dropWaiting(old, 'turned off'), delete old.queued, delete old.notBefore, delete old.starting // off: no retry, later start or place in line either
    if (given.group !== undefined) groupSet(old, given.group)
    if (o.archived !== undefined) archiveSet(old, o.archived)
    save()
    changed()
    return old
  }
  const s: Schedule = { ...(old ?? { id: randomUUID().slice(0, 8), on: true, project: '', preset: '', ws: 'new', prompt: '', when: '', rule: { days: [], times: [] } }), ...given }
  s.on = s.on !== false
  groupSet(s, s.group)
  const bot = botOf(s) // throws: Bots off, no such bot
  if (bot && !s.project) s.project = bot.projects?.[0] ?? state.projects.find(p => !p.kind && !p.archived)?.id ?? '' // its page's group; the ask isn't kept to it
  const proj = findProject(s.project)
  s.project = proj.id
  const aft = afterOf(o, s, old) // T9: after another task's run, instead of times or an event
  if (!old) {
    // what a new one leaves out (the CLI): a worktree each run, or the folder without git; the default agent
    if (o.ws === undefined) s.ws = proj.git === false ? 'local' : 'new'
    const agent = state.settings?.agent
    s.preset ||= agent && presetNamed(agent) && presetNamed(agent)!.agent !== 'command' ? agent : 'claude'
  }
  if (bot) {
    if (o.preset || s.workflow || s.widget) throw new Error('a bot, an agent, a workflow or an extension: one of them')
    if ((o.ws && o.ws !== 'new') || o.base || o.fresh || o.noSetup) throw new Error(`${bot.name} picks its workspaces: no workspace, base, fresh or setup choice for its task`)
    Object.assign(s, { preset: '', ws: 'new' })
    delete s.onlyIf
  }
  if (!s.workflow) delete s.workflow, delete s.source // '' clears it: a prompt again
  if (!s.widget) delete s.widget, !(bot && s.action === TIDY_ACTION) && delete s.action // W5: a bot's Tidy memory keeps its own
  if (!s.action) delete s.action // none: a fetch
  if (s.workflow && s.widget) throw new Error('a workflow or an extension, not both')
  const pr = presetNamed(s.preset) // an agent's: a command preset takes no prompt
  const ext = s.widget ? widgetUseCheck(s.widget, s.action) : undefined // throws: no such extension or action
  if (ext) {
    // a fetch or an action: no agent, no prompt (an action's argument, if any); a per-workspace one: one of the project's
    if (ext.scoped && ['new', 'local', 'local-new', 'same'].includes(s.ws)) throw new Error(`${ext.name} is per workspace: pick one of ${proj.name}'s`)
  } else if (s.workflow) {
    if (!flowsOn(state.settings) || !flowHooks.find) throw new Error('Workflows are off: turn them on in Settings › General › Pages')
    const wf = flowHooks.find({ id: s.workflow, source: s.source, project: proj.id }) // throws: no such workflow
    if (wf.source === 'builtin') throw new Error(`${wf.name} is a template: Use this… in Workflows copies it, then schedule the copy`)
    s.source = wf.source
    if (wf.where === 'here') throw new Error(`${wf.name} runs in a workspace you pick, not on a schedule: start it from that workspace's ⋯ › Run workflow`)
    // a scheduled run takes its inputs' defaults: each needed one must have one
    try {
      inputVals(wf.blocks.find(b => b.kind === 'start')?.inputs)
    } catch (e) {
      throw new Error(`${wf.name} can't run on a schedule: ${(e as Error).message} (a scheduled run takes its inputs' defaults: give it one in Start's inputs:, name=value)`)
    }
  } else if (!bot && !(pr ? pr.agent !== 'command' : isAgent(s.preset))) throw new Error(`pick an agent: ${s.preset || 'none'} isn't an agent's preset`)
  // A82: its agent's model and effort ('' or null: its own), checked as a new tab's; a bot's, a workflow's or an extension's: none
  for (const k of ['model', 'effort', 'perm'] as const) if (bot || s.workflow || s.widget || typeof s[k] !== 'string' || !s[k]!.trim()) delete s[k]
  else s[k] = s[k]!.trim()
  if (s.perm && !(PERM_ASKS as readonly string[]).includes(s.perm)) throw new Error('perm: auto, acceptEdits or plan (a scheduled run never bypasses its asks)') // A83
  if (s.perm && o.perm !== undefined && !withinCeiling(s.perm, state.settings?.agentPermMax)) throw new Error(`perm: above the permission ceiling (${state.settings!.agentPermMax}): Settings › Agents & profiles`) // A85
  if (s.model || s.effort || s.perm) modelCheck(pr?.agent ?? s.preset, s.model, s.effort, s.perm)
  if (s.ws === 'parent' && (s.workflow || s.widget)) throw new Error("in the same workspace as its run: that's for an agent's task")
  if (bot || s.workflow || (ext && !ext.scoped)) {
    // its runs go where the workflow says; an extension's: nowhere
  } else if (s.ws === 'new' || s.ws === 'same') {
    if (proj.git === false) throw new Error(`${proj.name} isn't a git repository: run it in its folder instead of a new workspace`)
  } else if (s.ws === 'parent') {
    if (!aft) throw new Error("in the same workspace as its run: that's for a task that runs after another")
  } else if (s.ws !== 'local' && s.ws !== 'local-new') {
    const ws = findWs(s.ws)
    if (ws.project !== proj.id) throw new Error(`${ws.id} isn't in ${proj.name}`)
    s.ws = ws.id
  }
  // a base branch: a new workspace's only ('' clears it; a task moved elsewhere drops it)
  // ponytail: a branch that isn't there is a failed run, not a refusal here (syncBase may fetch it by then)
  if (s.base != null && typeof s.base !== 'string') throw new Error('base? a branch name') // null: cleared, as ''
  s.base = s.base?.trim() || undefined
  if (s.base?.startsWith('-')) throw new Error(`base ${s.base}? a branch, not an option`)
  // same: the workspace its first run made (sameWs), for every run after; another where or project drops it
  if (s.ws !== 'same' || s.workflow || s.widget || bot || (old && old.project !== s.project)) delete s.sameWs
  const making = (s.ws === 'new' || s.ws === 'same') && !s.workflow && !s.widget && !bot // its runs make a worktree: the first one, or each
  if (!making) {
    if (o.base?.trim()) throw new Error('a base branch is for a new workspace each run')
    delete s.base
  }
  // no setup script: likewise (false or null clears it)
  if (s.noSetup != null && typeof s.noSetup !== 'boolean') throw new Error('noSetup? true or false')
  if (!s.noSetup || !making) {
    if (o.noSetup) throw new Error('without the setup script is for a new workspace each run')
    delete s.noSetup
  }
  // fresh: a run into a workspace it shares (one you picked, its folder's, the same one) starts a new agent tab
  // instead of telling the agent there (Continue, unset)
  if (s.fresh != null && typeof s.fresh !== 'boolean') throw new Error('fresh? true or false')
  if (!s.fresh || ['new', 'local-new'].includes(s.ws) || s.workflow || s.widget || bot) {
    if (o.fresh) throw new Error('start fresh is for runs that share a workspace (its folder, the same one, or one you pick)')
    delete s.fresh
  }
  s.prompt = s.prompt?.trim() ?? ''
  if (!s.prompt && !ext) throw new Error(s.workflow ? 'what should the workflow work on? (its task)' : 'the prompt is empty')
  // #5 Report to: me (unset for yours), ai, maker (unset for an agent's: madeBy, set as it's made) or an agent's tab
  // (its id, name or ws/name: core's resolveTarget)
  if (old) s.madeBy = old.madeBy // its maker as it was made, never edited
  else if (s.madeBy != null && !state.tabs.some(t => t.id === s.madeBy)) delete s.madeBy
  if (s.reportTo === null || s.reportTo === '') delete s.reportTo
  else if (typeof s.reportTo === 'string' && s.reportTo.startsWith('bot:')) {
    const to = botOf({ askBot: s.reportTo.slice(4) })!
    if (to.id === bot?.id) throw new Error(`report to ${to.name}? it has its answer already`)
    s.reportTo = `bot:${to.id}`
  } else if (s.reportTo !== undefined && !['me', 'ai', 'maker'].includes(s.reportTo)) {
    const t = (() => { try { return resolveTarget(String(s.reportTo).replace(/^@/, '')) } catch { return undefined } })()
    if (!t || !tracked(t)) throw new Error(`report to ${s.reportTo}? me, ai, maker (the agent that made it), bot:<name> or an agent's tab`)
    s.reportTo = t.id
  }
  if (s.reportTo === 'maker' && !s.madeBy) throw new Error('report to its maker? no agent made this task: me, ai or an agent tab')
  if (s.reportTo === (s.madeBy ? 'maker' : 'me')) delete s.reportTo // the default
  // T1: Tell me (unset: when it needs you or fails)
  if (s.notify != null && !['never', 'needs', 'always'].includes(s.notify)) throw new Error('tell you? never, needs (when it needs you or fails) or always')
  if (!s.notify || s.notify === 'needs') delete s.notify
  // T2: a run the Mac slept through (unset: catchup for at most 2 times a day), until when (minutes after midnight)
  if (s.missed != null && s.missed !== 'skip' && s.missed !== 'catchup') throw new Error('if the Mac sleeps through it? skip or catchup')
  if (!s.missed) delete s.missed
  if (s.catchUntil != null && (!Number.isInteger(s.catchUntil) || s.catchUntil < 0 || s.catchUntil >= 1440)) throw new Error('catch up until? minutes after midnight (0-1439)')
  if (s.catchUntil == null) delete s.catchUntil
  if (s.onLowBattery != null && typeof s.onLowBattery !== 'boolean') throw new Error('on a low battery too? true or false')
  if (!s.onLowBattery) delete s.onLowBattery
  delete s.catchup // edited: one waiting goes
  s.onlyIf = onlyIfOf(s.onlyIf, s) // T3
  if (!s.onlyIf) delete s.onlyIf, delete s.lastHead
  checkSet(s, o, old)
  // T5: its run workspaces kept (a new workspace each run only: unset 5, 0 all), one that did nothing archived as it ends
  if (s.keep != null && (!Number.isInteger(s.keep) || s.keep < 0 || s.keep > 100)) throw new Error('keep how many of its workspaces? 0 (all) to 100')
  if (s.emptyGone != null && typeof s.emptyGone !== 'boolean') throw new Error('emptyGone? true or false')
  if (s.keep == null || s.ws !== 'new' || s.workflow || s.widget || bot) delete s.keep, delete s.kept
  if (s.emptyGone !== false || s.ws !== 'new' || s.workflow || s.widget || bot) delete s.emptyGone
  // R6: Run without locked secrets (unset: it waits for them); turned on while it waits: that run starts now (below: an
  // edit ends any wait)
  if (s.noSecrets != null && typeof s.noSecrets !== 'boolean') throw new Error('noSecrets? true or false')
  if (!s.noSecrets) delete s.noSecrets
  if (s.askBot !== old?.askBot) delete s.vaultUsed // W119: another bot's vault
  if (s.important != null && typeof s.important !== 'boolean') throw new Error('important? true or false')
  if (!s.important) delete s.important
  const unwait = !!s.noSecrets && !old?.noSecrets && old?.again?.why === 'secret' && s.on && !s.archived && !o.archived && !safeOn() ? old.again : undefined
  // T8: its runs' time limit, in minutes of its agent's working time (unset: settings.scheduleMaxMinutes; 0: none); a
  // workflow has its own budget, an extension's run ends at once
  if (s.maxMinutes != null && (!Number.isInteger(s.maxMinutes) || s.maxMinutes < 0 || s.maxMinutes > 1440)) throw new Error('time limit? minutes, 0 (none) to 1440')
  if (s.maxMinutes == null || s.workflow || s.widget) delete s.maxMinutes
  // C25: what one run may spend (verify.ts goalSet's bounds)
  if (s.maxUsd != null && (typeof s.maxUsd !== 'number' || !(s.maxUsd > 0) || s.maxUsd > 1000)) throw new Error('spend at most a run? dollars, over 0 to 1000')
  if (s.maxUsd == null || s.workflow || s.widget || bot) delete s.maxUsd
  if (s.openPr != null && (!Number.isInteger(s.openPr) || s.openPr < 1 || s.openPr > 50)) throw new Error('its open PRs at most? 1 to 50, or none')
  if (s.openPr == null || s.widget || s.askBot) delete s.openPr // R70
  if (s.keepTabs != null && (!Number.isInteger(s.keepTabs) || s.keepTabs < 0 || s.keepTabs > 100)) throw new Error('keep how many of its tabs? 0 (all) to 100')
  if (s.keepTabs == null || !s.fresh) delete s.keepTabs // Start fresh's only
  if (!s.on || o.archived) delete s.queued, delete s.notBefore, delete s.starting
  // T6: edited (on again, a field fixed): its failures start over
  if (s.on) delete s.fails, delete s.pausedWhy, delete s.pausedField
  delete s.again
  s.name = s.name?.trim() || undefined
  // S77: a bot's, new or changed: never an agent that never asks (whatever the ceiling lowers it to), nor one above it
  if (o.fromBot) s.fromBot = o.fromBot
  else if (o.fromBot === null) delete s.fromBot
  if (o.fromBot && !bot && !s.workflow && !s.widget && (startsAskless(s, 'auto') || startsAskless({ preset: s.preset, perm: runPerm(s.preset, s.perm) }))) throw new Error(`a bot can't start an agent ${askless()}: the user starts it`)
  // T4: on an event instead of a clock (no times, no next); what it heard starts over when the event changes
  const trig = aft ? undefined : triggerOf(s.trigger, s) // after another task: its old event goes (one trigger a task)
  const what = (t?: TaskTrigger) => JSON.stringify([t?.event, t?.branch, t?.label])
  if (!trig || what(trig) !== what(old?.trigger)) delete s.marks, delete s.seen
  if (trig && HEARD.includes(trig.event) && proj.kind) throw new Error(`on ${trig.event === 'webhook' ? 'a webhook' : `${trig.event}`}: ${proj.name} isn't a project an agent works in`) // heard by Laki, on every project
  else if (trig && !HEARD.includes(trig.event) && (proj.kind || proj.git === false || (!proj.host && !onGitHub(proj.path)))) throw new Error(`on an event: ${proj.name} isn't a GitHub repository (its origin), so there's nothing to hear`)
  // W7: a bot's routine on an event: only in a project it works in (its Projects), as its tools are (bots.ts botScope)
  if (trig && bot?.projects?.length && !bot.projects.includes(proj.id)) throw new Error(`${bot.name} works in ${bot.projects.map(x => state.projects.find(p => p.id === x)?.name ?? x).join(', ')}: not ${proj.name}, so its events can't ask it (its Projects first)`)
  if (trig) Object.assign(s, { trigger: trig, when: '', rule: { days: [], times: [] } })
  else delete s.trigger
  if (aft) Object.assign(s, { after: aft, when: '', rule: { days: [], times: [] } })
  else delete s.after
  if (aft?.task !== old?.after?.task) delete s.afterRun
  if (s.tz != null && typeof s.tz !== 'string') throw new Error('which time zone? Europe/London')
  if (!s.tz?.trim() || trig || aft) delete s.tz // '' or null: the Mac's
  else if (!(s.tz = zoneOf(s.tz))) throw new Error(`time zone ${o.tz}? its name: Europe/London, America/New_York, UTC`)
  if (!trig && !aft && (!old || o.when !== undefined || s.tz !== old.tz || old.trigger || old.after)) {
    const r = parseWhen(s.when ?? '', clock(), s.tz)
    if ('error' in r) throw new Error(r.error)
    s.rule = r
  }
  s.next = s.on && !s.archived ? nextRun(s.rule, clock()) : undefined
  if (o.archived !== undefined) archiveSet(s, o.archived)
  state.schedules = old ? state.schedules!.map(x => (x === old ? s : x)) : [...state.schedules!, s]
  if (unwait) s.again = unwait // starts now
  else if (old?.again) (s.again = old.again), dropWaiting(s, s.on && !s.archived ? 'edited' : 'turned off')
  save()
  changed()
  if (unwait) void againGo(s, clock(), 'set to run without locked secrets').catch(e => log(`schedule: ${(e as Error).message}`))
  return s
}

// Duplicate (the page's, laki schedule copy): its settings and schedule under a new id, named … (copy), its group kept, no
// runs, and off, so it never fires twice by surprise: you change the time or the prompt and turn it on
export function scheduleCopy(id: string): Schedule {
  const old = findSchedule(id)
  const name = `${(old.name || old.prompt.split('\n')[0].trim() || old.widget || 'Task').slice(0, 70)} (copy)`
  const s = scheduleSet({ ...Object.fromEntries(SCHEDULE_IN.filter(k => old[k] !== undefined).map(k => [k, structuredClone(old[k])])), name, on: false })
  if (old.checkTrust) (s.checkTrust = { ...old.checkTrust }), save() // as you trusted them, not as they are now
  return s
}

// Skip next run (the page's ⋯, laki schedule skip): the run due at its next time doesn't happen, nor a catch-up of it
// (scheduleTick: logged, the time after as usual); off: back. A task on an event or after another task has none to skip
export function scheduleSkip(o: { id: string; off?: boolean }) {
  const s = findSchedule(o.id)
  if (o.off) return (s.skip !== undefined && (delete s.skip, save(), changed()), s)
  if (s.trigger || s.after || s.next === undefined) throw new Error(`${titleOf(s)} runs ${s.trigger ? 'on an event' : s.after ? 'after another task' : 'at no time now'}: no next run to skip`)
  s.skip = s.next
  save()
  changed()
  log(`schedule ${s.id}: its run at ${new Date(s.next).toISOString()} skipped (you asked)`)
  return s
}
const SKIP_SLACK = 60e3 // the due time it was asked at: a minute either way

export function scheduleRm(id: string, dependents?: 'off') {
  const s = findSchedule(id)
  orphans(s, 'deleted', dependents) // T9
  state.schedules = state.schedules!.filter(x => x !== s)
  save()
  changed()
}

// ---------- T9: a task after another's run: done (it ended done) or any (however it ended: done, failed, stopped; a
// failed start too, past its retry), due at once as that run ends, once per run (afterRun), then as every run is: the queue,
// its plan limit, Only if, its time limit, retries; at most perDay (unset 10) a day. ws 'parent': in that run's workspace.
// One trigger a task: times, an event or after. In one project; no loops; a chain of CHAIN_MAX at most
const CHAIN_MAX = 5
const titleOf = (s: Schedule) => s.name || s.prompt.split(/\s+/).slice(0, 6).join(' ') || s.id
const waiters = (id: string) => (state.schedules ?? []).filter(x => x.after?.task === id)
// the longest chain of tasks waiting on id, it not counted
const below = (id: string, seen = new Set<string>()): number => (seen.has(id) ? 0 : (seen.add(id), Math.max(0, ...waiters(id).map(x => 1 + below(x.id, seen)))))
function afterOf(o: ScheduleIn, s: Schedule, old?: Schedule): TaskAfter | undefined {
  const said = typeof o.when === 'string' ? parseAfter(o.when) : undefined // "after Nightly deps", the English line's
  const given = o.after as unknown
  const set = given != null && given !== ''
  const trig = o.trigger != null && (o.trigger as unknown) !== ''
  const timed = typeof o.when === 'string' && !!o.when.trim() && !said
  if ((set || said) && (trig || (set && timed))) throw new Error('one trigger a task: at times, on an event or after another task')
  let v: Partial<TaskAfter> | undefined
  if (said) {
    const mine = (state.schedules ?? []).filter(x => x.id !== s.id && x.project === s.project && !x.archived)
    const name = said.name.toLowerCase()
    const hits = mine.filter(x => x.id === said.name || x.name?.toLowerCase() === name)
    if (hits.length > 1) throw new Error(`${hits.length} tasks are named ${said.name}: use its id (laki schedule ls)`)
    if (!hits.length) throw new Error(`after which task? none in ${s.project} is named ${said.name}`)
    v = { ...(set ? (given as Partial<TaskAfter>) : old?.after), task: hits[0].id, when: said.when }
  } else if (set) v = given as Partial<TaskAfter>
  else if (given !== undefined || trig || timed) return undefined // cleared, or another trigger now
  else v = old?.after
  if (!v) return undefined
  if (typeof v !== 'object' || typeof v.task !== 'string') throw new Error('after which task? its id')
  const p = state.schedules?.find(x => x.id === v!.task)
  if (!p) throw new Error(`after which task? there's no task ${v.task}`)
  if (p.id === s.id) throw new Error("a task can't run after itself")
  if (p.project !== s.project) throw new Error(`${titleOf(p)} is in another project: a task runs after one of its own project's`)
  if (p.archived) throw new Error(`${titleOf(p)} is archived: restore it first`)
  const when = v.when ?? 'done'
  if (when !== 'done' && when !== 'any') throw new Error('after it ends how? done (ended done) or any (however it ended)')
  if (v.perDay != null && (!Number.isInteger(v.perDay) || v.perDay < 1 || v.perDay > 100)) throw new Error('runs a day at most? 1 to 100')
  const up: Schedule[] = [] // the chain above it, nearest first
  for (let t: Schedule | undefined = p; t && !up.includes(t); t = t.after && state.schedules?.find(x => x.id === t!.after!.task)) {
    if (t.id === s.id) throw new Error(`a loop: ${[s, ...up, s].map(titleOf).join(' → ')} would wait on each other`)
    up.push(t)
  }
  const n = up.length + 1 + below(s.id)
  if (n > CHAIN_MAX) throw new Error(`a chain of ${CHAIN_MAX} tasks at most: this one would make ${n}`)
  return { task: p.id, when, ...(v.perDay != null && { perDay: v.perDay }) }
}
// a task deleted or archived: the tasks waiting on it are off (Fix on the page), once you said so (dependents 'off')
function orphans(s: Schedule, how: 'deleted' | 'archived', ok?: unknown) {
  const all = waiters(s.id)
  const live = all.filter(x => !x.archived)
  if (live.length && ok !== 'off') throw new Error(`${live.map(titleOf).join(', ')} ${live.length > 1 ? 'wait' : 'waits'} on it: ${how === 'deleted' ? 'deleting' : 'archiving'} it turns ${live.length > 1 ? 'them' : 'it'} off (dependents: 'off', the CLI's --force)`)
  for (const x of all) {
    Object.assign(x, { on: false, next: undefined, pausedWhy: `it runs after ${titleOf(s)}, which was ${how}`, pausedField: 'after' })
    delete x.queued, delete x.notBefore, delete x.again, delete x.starting
    log(`scheduled task ${x.id}: off, ${x.pausedWhy}`)
  }
}
// a run ended (its state, or a failed start with no retry waiting): the tasks waiting on its task, once per run
export function afterEnded(r: ScheduleRun) {
  if (safeOn()) return // safe mode: none starts on its own (safe.ts)
  const st: RunState | undefined = r.state ?? (!r.ok && r.retry === undefined && !r.skipped && !r.what.startsWith('skipped:') ? 'failed' : undefined)
  if (!st || st === 'running' || st === 'waiting') return
  for (const d of waiters(r.schedule).filter(x => x.on && !x.archived && x.afterRun !== r.id && (x.after!.when === 'any' || st === 'done'))) {
    d.afterRun = r.id
    save()
    void afterGo(d, r, st).catch(e => log(`scheduled task ${d.id}: ${firstLine(e)}`))
  }
}
async function afterGo(d: Schedule, r: ScheduleRun, st: RunState, now = clock()) {
  const p = state.schedules?.find(x => x.id === r.schedule)
  const words = `after ${p ? stamp(titleOf(p), r.at) : r.name} (${st})`
  const today = todayOf(d, now).after
  if (today >= (d.after!.perDay ?? EVENT_DAY)) return void logRun({ id: randomUUID().slice(0, 8), schedule: d.id, project: d.project, name: runName(d, now), at: now, ok: true, skipped: true, after: r.id, what: `skipped: ${words}, ${today} today already (its most)` })
  if (d.queued !== undefined) lineSkip(d) // the one before still waits its turn: this one waits instead
  if (full(now)) return inLine(d, now)
  const mark = startMark(d, { at: now, late: words })
  await starting(() => runSchedule(d, now, { late: words, mark }))
}
// ws 'parent': the workspace of the run it ran after
function parentWs(s: Schedule) {
  const r = state.runs?.find(x => x.id === s.afterRun)
  const w = r?.ws ? state.workspaces.find(x => x.id === r.ws) : undefined
  if (!w) throw new Error(r ? `${r.name}'s run has no workspace to go on in` : 'it goes on in the workspace of the run it waits on: none yet')
  return w
}

// T3: a run condition, checked as given (a client's JSON): not for a workflow or an extension (they decide for themselves)
function onlyIfOf(v: unknown, s: Schedule): OnlyIf | undefined {
  if (v == null || v === '') return undefined
  const o = v as Partial<Record<string, unknown>>
  if (s.workflow || s.widget) throw new Error("only if…: a run condition is for an agent's task (a workflow or an extension decides for itself)")
  if (o.kind === 'commits') return { kind: 'commits' }
  if (o.kind === 'prs') {
    if (o.what !== 'failing' && o.what !== 'review' && o.what !== 'any') throw new Error('only if which PRs? failing, review or any')
    return { kind: 'prs', what: o.what }
  }
  if (o.kind === 'issues') {
    const label = typeof o.label === 'string' ? o.label.trim().slice(0, 100) : ''
    return { kind: 'issues', ...(label && { label }) }
  }
  if (o.kind === 'cmd') {
    const cmd = typeof o.cmd === 'string' ? o.cmd.trim() : ''
    if (!cmd) throw new Error('only if what? a command (exit 0: it runs)')
    return { kind: 'cmd', cmd: cmd.slice(0, 2000) }
  }
  if (o.kind === 'limit') {
    if (o.window !== '5h' && o.window !== 'week') throw new Error('only if which plan limit? 5h or week')
    const left = Number(o.left)
    if (!Number.isInteger(left) || left < 1 || left > 99) throw new Error('only if how much of the plan limit is left? 1 to 99 (%)')
    return { kind: 'limit', window: o.window, left }
  }
  throw new Error('only if? commits, prs, issues, cmd or limit')
}
// a limit condition's window of an account's: Claude's 5-hour (a quota source's Session), the week (the one for every
// model over a model's own); past its reset, 0 used
// ponytail: the first such window: a Weekly · <model> one is read only when there's no plain Weekly
const limitWindow = (ws: UsageWindow[], which: '5h' | 'week', now: number) => {
  const all = ws.filter(w => !w.note && (which === '5h' ? /^(5-hour|session)/i : /^weekly/i).test(w.label))
  const w = all.find(x => !x.label.includes(' · ')) ?? all[0]
  return w && { used: w.resets && w.resets <= now ? 0 : w.used, resets: w.resets }
}
// T3: whether to run now: skip says why not; check, {{check}} in the prompt (the command's first line, the PRs or
// issues found, the base's head); head: the base's, kept once an agent starts (commits). A gh or git failure fails the run
async function onlyIfCheck(s: Schedule, now: number): Promise<{ skip?: string; check: string; head?: string; fail?: string; wait?: number }> {
  const o = s.onlyIf!
  if (o.kind === 'limit') {
    // wait: its reset, when the run may wait for it
    const agent = presetNamed(s.preset)?.agent ?? s.preset
    const w = LIMIT_AGENTS.includes(agent) ? limitWindow((await usageOf(s.preset, now))?.windows ?? [], o.window, now) : undefined
    if (!w) return { check: '' } // no limit known for that agent: it runs
    const left = Math.max(0, 100 - w.used)
    if (left >= o.left) return { check: `${left}%` }
    return { skip: `${left}% of its ${o.window === '5h' ? '5-hour' : 'weekly'} plan limit left, under ${o.left}%`, check: '', ...(w.resets && w.resets > now && { wait: w.resets }) }
  }
  const p = findProject(s.project)
  const since = s.agentAt ?? 0 // its last run that started an agent (W52: on the task, not in the log every task shares)
  if (o.kind === 'commits') {
    const base = s.base || (await branches(p.id)).main || 'HEAD'
    await git(p, ...SAFE_GIT, 'fetch', '--quiet', 'origin', base === 'HEAD' ? base : `refs/heads/${base}`).catch(() => {}) // none (no origin, offline): the local branch as it is
    const head = await git(p, 'rev-parse', '--verify', '--quiet', `origin/${base}^{commit}`).catch(() => git(p, 'rev-parse', '--verify', `${base}^{commit}`))
    if (s.lastHead && head === s.lastHead) return { skip: `no new commits on ${base}`, check: '' }
    return { head, check: head.slice(0, 12) }
  }
  if (o.kind === 'prs') {
    type P = { number: number; isDraft?: boolean; reviewDecision?: string; statusCheckRollup?: { conclusion?: string; state?: string }[] }
    const args = ['pr', 'list', '--state', 'open', '--limit', '100', '--json', 'number,isDraft,reviewDecision,statusCheckRollup']
    ghCount(args)
    const prs = JSON.parse((await ghRun(p, 'gh', args, { cwd: p.path, timeout: 60000 })).stdout || '[]') as P[]
    const failing = (x: P) => (x.statusCheckRollup ?? []).some(c => /^(FAILURE|ERROR|TIMED_OUT|CANCELLED|STARTUP_FAILURE)$/.test(c.conclusion || c.state || ''))
    const hit = prs.filter(x => (o.what === 'any' ? true : o.what === 'failing' ? failing(x) : !x.isDraft && x.reviewDecision === 'REVIEW_REQUIRED'))
    if (!hit.length) return { skip: o.what === 'failing' ? 'no PR with failing checks' : o.what === 'review' ? 'no PR waiting for review' : 'no open PR', check: '' }
    return { check: hit.map(x => `#${x.number}`).join(' ') }
  }
  if (o.kind === 'issues') {
    const args = ['issue', 'list', '--state', 'open', '--limit', '50', '--json', 'number,createdAt', ...(o.label ? ['--label', o.label] : [])]
    ghCount(args)
    const issues = JSON.parse((await ghRun(p, 'gh', args, { cwd: p.path, timeout: 60000 })).stdout || '[]') as { number: number; createdAt?: string }[]
    const fresh = issues.filter(x => Date.parse(x.createdAt ?? '') > since)
    if (!fresh.length) return { skip: `no new issues${o.label ? ` labeled ${o.label}` : ''}`, check: '' }
    return { check: fresh.map(x => `#${x.number}`).join(' ') }
  }
  // a command of yours (never an agent's or remote access's: main.ts)
  const r = await shCheck(p, o.cmd)
  if ('fail' in r) return { fail: r.fail, check: '' }
  const line = r.out.split('\n')[0].slice(0, 200)
  if (r.code !== 0) return { skip: `its check said no (${r.code === 'timeout' ? 'over 60 s' : `exit ${r.code}`})${line ? `: ${line}` : ''}`, check: '' }
  return { check: line }
}

// a script of yours before a run, in the project's folder, 60 s, with none of the daemon's own environment but PATH, HOME and their like (S48: keptEnv); a repo whose .laki.json waits for your trust doesn't run it
async function shCheck(p: Project, cmd: string): Promise<{ fail: string } | { code: number | 'timeout'; out: string; err: string }> {
  if (p.host) return { fail: `${p.name} is on another machine: a check command runs only for a project on this Mac` }
  if (cfgWait(p)) return { fail: `not checked: ${p.name}'s .laki.json changed and waits for your trust (Settings › the project)` }
  return run('/bin/sh', ['-c', cmd], { cwd: p.path, env: keptEnv(process.env), timeout: 60000, maxBuffer: 1 << 20 }).then(
    x => ({ code: 0, out: String(x.stdout).trim(), err: '' }),
    (e: { code?: number | string; stdout?: string; stderr?: string; killed?: boolean }) => e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? { fail: 'its command printed over 1 MB: print less' } : ({ code: e.killed ? ('timeout' as const) : typeof e.code === 'number' ? e.code : 1, out: String(e.stdout ?? '').trim(), err: String(e.stderr ?? '').trim() }),
  )
}

// ---------- Check first: a task's own script, run before its agent starts (after its condition and its plan limit). What
// it prints is {{check.output}} in the prompt, fenced as data (an issue's title is a stranger's); nothing printed, or
// exit 78: nothing to do, no agent. Another exit is a failed run. Run now runs it too: its prompt needs what it prints.
// The project's own files it names are kept as you trusted them when you set it (checkTrust): one changed since (an
// agent's commit, a pull) runs nothing and turns the task off until you trust it as it is now (scheduleTrust)
// A task runner's own file counts too (npm run check: package.json; make: its Makefile), and a script named without its
// extension (node scripts/check) (S48)
// ponytail: only those, not what they run in turn (the script package.json's check names)
const CHECK_OUT = 20_000 // of what it prints, in the prompt
const CHECK_KEPT = 1000 // and in the run's log
const NOTHING = 78
const TRUST_SHOWN = 20_000 // of a file, in the trust dialog: past it, the dialog says so
// the files it named as you set it that aren't as they were (gone counts), or ones there since
const checkMoved = (s: Schedule) => {
  const now = s.check ? namedIn(findProject(s.project), s.check) : {}
  const was = s.checkTrust ?? {}
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(k => was[k] !== now[k])
}
const movedWords = (files: string[]) => `its check's ${files.join(', ')} changed since you trusted ${files.length > 1 ? 'them' : 'it'}`
function checkSet(s: Schedule, o: ScheduleIn, old?: Schedule) {
  if (s.check != null && typeof s.check !== 'string') throw new Error('check first? a command')
  s.check = s.check?.trim()
  if (s.check && s.check.length > 4000) throw new Error(`check first: ${s.check.length} characters, 4,000 at most: put it in a script`)
  if (!s.check || s.widget) {
    if (o.check?.trim()) throw new Error("check first: that's for an agent's, a workflow's or a bot's task (an extension decides for itself)")
    return void (delete s.check, delete s.checkTrust)
  }
  const p = findProject(s.project)
  if (p.host) throw new Error(`${p.name} is on another machine: a check runs only for a project on this Mac`)
  if (s.check !== old?.check || (o.check !== undefined && s.project !== old.project)) s.checkTrust = namedIn(p, s.check) // yours, as you typed it now, or moved it to another project (an agent can't give check)
  else if (o.on === true && checkMoved(s).length) throw new Error(`${movedWords(checkMoved(s))}: look at it in Scheduled tasks and trust it first`)
}
async function checkRun(s: Schedule): Promise<{ moved?: string[]; fail?: string; skip?: string; out: string; err?: string; code?: number | 'timeout' }> {
  const moved = checkMoved(s)
  if (moved.length) return { moved, out: '' }
  const r = await shCheck(findProject(s.project), s.check!)
  if ('fail' in r) return { fail: r.fail, out: '' }
  const said = (t: string) => (l => (l ? `: ${l.slice(0, 200)}` : ''))(t.split('\n')[0])
  if (r.code === NOTHING) return { ...r, skip: `its check found nothing to do${said(r.out)}` }
  if (r.code !== 0) return { ...r, fail: `its check failed (${r.code === 'timeout' ? 'over 60 s' : `exit ${r.code}`})${said(r.err || r.out)}` }
  return r.out ? r : { ...r, skip: 'its check found nothing to do (it printed nothing)' }
}
const cutOut = (out: string) => (out.length > CHECK_OUT ? `${out.slice(0, CHECK_OUT)}\n… (cut: ${out.length} characters in all)` : out)
const fillCheck = (prompt: string, out: string) =>
  prompt.includes('{{check.output}}') ? `${prompt.replaceAll('{{check.output}}', "(its check's output, below)")}\n\n${untrusted('What its check printed')}\n${fenced(cutOut(out))}` : prompt
// a file's text for the trust dialog: what's cut said first, characters you wouldn't see (direction marks) written out
const asRead = (t: string) => `${t.length > TRUST_SHOWN ? `NOT ALL OF IT: ${t.length - TRUST_SHOWN} more characters aren't shown. Read the file itself before you trust it.\n\n` : ''}${t.slice(0, TRUST_SHOWN).replace(new RegExp(HIDDEN.source, 'gu'), c => (c === '\r' ? '' : `⟨U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}⟩`))}`
// Trust (the page's, on a task its check's change turned off): no hash, its script and those files as they are now; with
// the hash it showed, trusted as they are and the task on again
export function scheduleTrust(o: { id: string; hash?: string }) {
  const s = findSchedule(o.id)
  if (!s.check) throw new Error(`${titleOf(s)} has no check`)
  const p = findProject(s.project)
  const now = namedIn(p, s.check)
  const hash = createHash('sha256').update(JSON.stringify([s.check, now])).digest('hex')
  const moved = checkMoved(s)
  if (o.hash === undefined) return { hash, check: s.check, moved, files: Object.keys(now).map(path => ({ path, text: asRead(readFileSync(join(p.path, path), 'utf8')) })) }
  if (o.hash !== hash) throw new Error("its check's files changed since you looked: look at them again")
  s.checkTrust = now
  scheduleSet({ id: s.id, on: true })
  return { hash, check: s.check, moved: [], files: [] }
}

// W18: Schedules' Test check: the form's script (saved or not) run as a run's would be, and what that run would do: run
// (exit 0 and something printed), skip (exit 78, or nothing), fail (any other, over 60 s, or not run at all). Nothing is
// started or logged. A saved one whose files changed isn't run until you trust it. The user's alone (gates.ts)
export async function scheduleTestCheck(p: { id?: string; project?: string; check?: string }): Promise<{ would: 'run' | 'skip' | 'fail'; code?: number | 'timeout'; out: string; err?: string; why?: string }> {
  const check = typeof p.check === 'string' ? p.check.trim() : ''
  if (!check) throw new Error('no check to try: type a command')
  const was = p.id ? state.schedules?.find(x => x.id === p.id) : undefined
  const proj = findProject(p.project || was?.project || '')
  const c = await checkRun({ ...was, project: proj.id, check, checkTrust: was?.check === check && was.project === proj.id ? was.checkTrust : namedIn(proj, check) } as Schedule)
  const why = c.moved ? `${movedWords(c.moved)}: trust it first` : (c.fail ?? c.skip)
  return { would: c.moved || c.fail ? 'fail' : c.skip ? 'skip' : 'run', ...(c.code !== undefined && { code: c.code }), out: c.out.slice(0, CHECK_OUT), ...(c.err && { err: c.err.slice(0, CHECK_OUT) }), ...(why && { why }) }
}

// W3: Schedules' Test now: a run condition (the form's, saved or not) checked as its next run would, nothing more: no
// agent, no run in the log, its last head and runs as they were. A command's: 60 s at most, as a run's (the user's
// alone: gates.ts)
// check: its script tried instead (Try it), its output given back; a saved one whose files changed isn't run
export async function scheduleTestOnlyIf(p: { id?: string; project?: string; onlyIf?: unknown; preset?: string; base?: string; check?: string }): Promise<{ ok: boolean; check: string; why?: string }> {
  const was = p.id ? state.schedules?.find(x => x.id === p.id) : undefined
  const s = { ...(was ?? {}), project: p.project || was?.project, preset: p.preset || was?.preset, base: p.base ?? was?.base } as Schedule
  findProject(s.project)
  if (typeof p.check === 'string') return scheduleTestCheck(p).then(t => ({ ok: t.would === 'run', check: t.out, ...(t.why && { why: t.why }) }))
  s.onlyIf = onlyIfOf(p.onlyIf === undefined ? was?.onlyIf : p.onlyIf, s)
  if (!s.onlyIf) throw new Error('no run condition to test: pick one under Options')
  const c = await onlyIfCheck(s, Date.now())
  return { ok: !c.skip && !c.fail, check: c.check, ...((c.fail || c.skip) && { why: c.fail || c.skip }) }
}

// ---------- T4: a task on an event instead of a clock: CI failing on a branch, a PR opened or reviewed, an issue opened,
// a push, a /laki comment. Heard by eventTick (every 3 minutes, slow while idle; never while GitHub's quota is low, as the PR scans): one
// gh call per project and kind a tick, shared by its tasks. A task's first read only notes what's there (marks, seen).
// An SSH host's project too: its origin read there (inbound.ts repoOf, kept an hour), then gh asks GitHub from this Mac
// by that repo (-R, repos/<o>/<r>), git ls-remote and its runs' workspaces there as for any of its tasks. webhook: not
// read but heard: a signed POST to one of Settings › Webhooks (inbound.ts) runs the tasks naming it at once
// (scheduleHook), its body fenced as data
export const EVENTS: TaskEvent[] = ['ci.failed', 'pr.opened', 'pr.review', 'issue.opened', 'push', 'webhook', 'comment', 'away', 'back']
// heard, not read from GitHub (on any project an agent works in): a webhook's POST, your away and back (awayCheck)
const HEARD: TaskEvent[] = ['webhook', 'away', 'back']
const EVENT_GAP = 30 // minutes between a task's runs (unset)
const EVENT_DAY = 10 // runs a day at most (unset)
const CAPPED_KEPT = 5 // W15: past it, a rule's newest events kept with their log entry, to start by hand
const BOT_EVENT_DAY = 20 // W7: a bot's routine's, at most (its perDay up to it): the rest that day dropped, said once in its chat
const SEEN_KEPT = MOST + 50 // over what one look reads: an id that fell out of it while its row is still read would be heard again
const COMMENT_PAGES = 5 // a comment task's pages of 100 a kind a tick, at most
const HUNK_MAX = 4000 // a review comment's diff lines in the prompt: its last ones (the line it's on ends the hunk)
function triggerOf(v: unknown, s: Schedule): TaskTrigger | undefined {
  if (v == null || v === '') return undefined
  const o = v as Partial<Record<string, unknown>>
  if (s.workflow || s.widget) throw new Error("on an event: that's for an agent's task (a workflow has its own on:)")
  const event = o.event as TaskEvent
  if (!EVENTS.includes(event)) throw new Error(`on which event? ${EVENTS.join(', ')}`)
  const text = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, 100) : '')
  const branch = text('branch')
  const label = text('label')
  if (branch.startsWith('-')) throw new Error(`branch ${branch}? a branch, not an option`)
  if (o.by != null && o.by !== 'others' && o.by !== 'me' && o.by !== 'any') throw new Error('by whom? others, me or any')
  const num = (k: string, hi: number, what: string) => {
    if (o[k] == null) return undefined
    if (!Number.isInteger(o[k]) || (o[k] as number) < (k === 'gap' || k === 'wait' ? 0 : 1) || (o[k] as number) > hi) throw new Error(what)
    return o[k] as number
  }
  const gap = num('gap', 1440, 'minutes between its runs? 0 to 1440')
  const perDay = num('perDay', 100, 'runs a day at most? 1 to 100')
  if (o.soon != null && o.soon !== 'hold' && o.soon !== 'wait') throw new Error('an event too soon after a run? wait or hold')
  const most = { ...(gap !== undefined && { gap }), ...(o.soon === 'hold' && { soon: 'hold' as const }), ...(perDay !== undefined && { perDay }) }
  if (event === 'away' || event === 'back') {
    const away = num('away', 1440, 'away for at least how many minutes? 1 to 1440')
    const wait = event === 'back' ? num('wait', 5, 'wait how many minutes after you’re back? 0 to 5') : undefined
    return { event, ...(away !== undefined && { away }), ...(wait && { wait }), ...(gap !== undefined && { gap }), ...(perDay !== undefined && { perDay }) }
  }
  if (event === 'webhook') {
    const hook = text('hook')
    const names = (state.settings?.inHooks ?? []).map(h => h.name)
    if (!names.includes(hook)) throw new Error(names.length ? `which webhook? ${names.join(', ')}` : 'add a webhook first: Settings › Tunnels › Webhooks (laki hook add)')
    const hookEvent = text('hookEvent')
    if (hookEvent && !/^[\w.:-]{1,60}$/.test(hookEvent)) throw new Error(`its event ${hookEvent}? a word as the webhook sends it (issues, push, Issue)`)
    return { event, hook, ...(hookEvent && { hookEvent }), ...most }
  }
  if (event === 'comment') {
    // who may start it: your gh login, and these; word: the one after /laki that picks this task (/laki fix)
    if (o.logins != null && !Array.isArray(o.logins)) throw new Error('logins? a list of GitHub logins')
    const logins = [...new Set(((o.logins as unknown[] | undefined) ?? []).map(x => String(x).trim().replace(/^@/, '').toLowerCase()).filter(Boolean))]
    const bad = logins.find(x => !/^[a-z\d](?:[a-z\d-]{0,38})$/.test(x))
    if (bad) throw new Error(`login ${bad}? a GitHub login (letters, digits and -)`)
    if (logins.length > 20) throw new Error('20 logins at most')
    const word = text('word').replace(/^\/laki\s*/i, '').toLowerCase()
    if (word && !/^[\w-]{1,30}$/.test(word)) throw new Error(`the word ${word}? one word after /laki (fix, review)`)
    return { event, ...(logins.length && { logins }), ...(word && { word }), ...(o.reply === true && { reply: true }), ...most }
  }
  return { event, ...(branch && { branch }), ...(label && event === 'issue.opened' && { label }), ...(o.by && o.by !== 'any' && { by: o.by as 'others' | 'me' }), ...most }
}

const LAG = 10 * 60e3
const CI_TOP = 20
const GOING_BACK = 50
// a list event's place among its own: its id's number or time (ci:7, pr:3, issue:5, review:3:<time>); a comment's and a push's: as read
const when = (e: TaskEventIn) => (e.kind === 'pr.review' ? Date.parse(e.id.split(':').slice(2).join(':')) : e.kind === 'comment' || e.kind === 'push' ? 0 : Number(e.id.split(':')[1])) || 0
type Ask = <T>(key: string, f: () => Promise<T>) => Promise<T>
// what's new for one task since its last read: its marks and seen moved on (on the task as it is now: scheduleSet may
// have replaced it meanwhile); the first read only sets them
async function eventsOf(s: Schedule, p: Project, ask: Ask, repo?: string): Promise<{ evs: TaskEventIn[]; left?: string /* W118: that some weren't read */ }> {
  const t = s.trigger!
  const m = s.marks
  const branch = t.branch || (await ask('main', async () => (await branches(p.id)).main)) || 'main'
  const gh = <T>(args: string[]) => (a => ask(a.join(' '), () => (ghCount(a), ghRun(p, 'gh', a, { cwd: repo ? homedir() : p.path, timeout: 30000, maxBuffer: 32 << 20 /* W118: every review of 150 PRs, their text too */ }).then(r => JSON.parse(String(r.stdout) || '[]') as T))))(onRepo(args, repo))
  const me = t.by ? await ask('me', () => ghRun(p, 'gh', ['api', 'user', '--jq', '.login'], { timeout: 10000 }).then(r => String(r.stdout).trim().toLowerCase())) : ''
  const whose = (login?: string) => !t.by || (t.by === 'me') === (!!login && login.toLowerCase() === me)
  const marks: TaskMarks = {}
  const seen = new Set(s.seen)
  let left = ''
  const unread = (what: string, url = '') => void (left = `1 or more new ${what} not read: over ${MOST} since the last look${(u => (u ? `, ${u}` : ''))(plain(url.replace(/\/(pull|issues|actions)\/.*$/, '')))}`) // W118
  let out: TaskEventIn[] = []
  if (t.event === 'ci.failed') {
    // a run on the branch that ended failing, by its id (an older one may end after a newer); a pull_request run there is
    // a fork's (a branch of the repo's own has its own name): held
    type R = { databaseId: number; status?: string; conclusion?: string; event?: string; displayTitle?: string; url?: string }
    const { rows, cut } = await backTo(n => gh<R[]>(['run', 'list', '--branch', branch, '--limit', `${n}`, '--json', 'databaseId,status,conclusion,event,displayTitle,url']), r => r.databaseId > (m?.run ?? Infinity))
    if (cut) unread('CI runs', rows[0].url)
    const runs = m && m.run === undefined ? rows.slice(0, CI_TOP) : rows // a task from before W118 read only those: the older ones are old news
    const going = runs.filter(r => r.status !== 'completed').map(r => r.databaseId)
    // ponytail: GOING_BACK runs at most: one that waits days for an approval would keep 150 being read; that one failing later isn't heard
    marks.run = Math.max(m?.run ?? 0, runs[GOING_BACK]?.databaseId ?? 0, Math.min(Math.max(0, ...runs.map(r => r.databaseId)), ...going.map(id => id - 1))) // one still going ends after newer ones: read back to it
    // the newest few by seen alone: an old one run again may fail only now
    const failed = runs.filter((r, i) => (i < CI_TOP || r.databaseId > (m?.run ?? 0)) && r.status === 'completed' && /^(failure|timed_out|startup_failure)$/.test(r.conclusion ?? ''))
    out = failed.map(r => ({ id: `ci:${r.databaseId}`, kind: t.event, words: `CI failed on ${branch}`, title: r.displayTitle, url: r.url, branch, ...(/^pull_request/.test(r.event ?? '') && { fork: true }) }))
  } else if (t.event === 'pr.opened' || t.event === 'pr.review') {
    type R = { number: number; title?: string; url?: string; author?: { login?: string }; headRefName?: string; baseRefName?: string; isCrossRepository?: boolean; updatedAt?: string; reviews?: Review[]; latestReviews?: Review[] }
    // W118: for reviews the last updated first: one on an old PR is in the list too, back to what was read (less LAG: GitHub's search is a moment behind)
    const reviews = t.event === 'pr.review'
    const from = reviews && m ? `${new Date((Date.parse(m.reviewAt ?? '') || clock()) - LAG).toISOString().slice(0, 19)}Z` : ''
    const { rows, cut } = await backTo(
      n => gh<R[]>(['pr', 'list', '--state', 'open', ...(reviews ? ['--search', 'sort:updated-desc'] : []), '--limit', `${n}`, '--json', `number,title,url,author,headRefName,baseRefName,isCrossRepository${reviews ? ',updatedAt,reviews,latestReviews' : ''}`]),
      x => (reviews ? !!from && (x.updatedAt ?? '') > from : x.number > (m?.pr ?? Infinity)),
    )
    if (cut) unread(reviews ? 'PRs with something new' : 'PRs', rows[0].url)
    const prs = rows.filter(x => !t.branch || x.baseRefName === t.branch)
    const ev = (x: R, id: string, words: string): TaskEventIn => ({ id, kind: t.event, words, title: x.title, url: x.url, number: x.number, branch: x.headRefName, ...(x.isCrossRepository && { fork: true }) })
    if (t.event === 'pr.opened') {
      marks.pr = Math.max(m?.pr ?? 0, ...rows.map(x => x.number))
      out = prs.filter(x => x.number > (m?.pr ?? Infinity) && whose(x.author?.login)).map(x => ev(x, `pr:${x.number}`, `PR #${x.number} opened`))
    } else {
      marks.reviews = Object.fromEntries(Object.entries(m?.reviews ?? {}).sort((a, b) => Number(b[0]) - Number(a[0])).slice(0, 100)) // a PR off the list for a while keeps its mark
      marks.reviewAt = rows.reduce((a, x) => (x.updatedAt && x.updatedAt > a ? x.updatedAt : a), m?.reviewAt ?? '') || `${new Date(clock()).toISOString().slice(0, 19)}Z` // no PR yet: from now, however long till the next look
      for (const x of prs) {
        const all = [...(x.reviews ?? []), ...(x.latestReviews ?? [])].filter(y => y.submittedAt).sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!))
        const last = all.at(-1)?.submittedAt
        if (!last) continue
        marks.reviews[x.number] = last
        const mark = m?.reviews?.[x.number] ?? from // no mark of its own: since the last read
        const mine = m ? all.filter(y => y.submittedAt! > mark && whose(y.author?.login)) : []
        if (mine.length) out.push(ev(x, `review:${x.number}:${mine.at(-1)!.submittedAt}`, `PR #${x.number} reviewed: ${reviewWords(mine)}`))
      }
    }
  } else if (t.event === 'issue.opened') {
    type R = { number: number; title?: string; url?: string; author?: { login?: string } }
    const { rows: issues, cut } = await backTo(n => gh<R[]>(['issue', 'list', '--state', 'open', '--limit', `${n}`, '--json', 'number,title,url,author', ...(t.label ? ['--label', t.label] : [])]), x => x.number > (m?.issue ?? Infinity))
    if (cut) unread('issues', issues[0].url)
    marks.issue = Math.max(m?.issue ?? 0, ...issues.map(x => x.number))
    out = issues.filter(x => x.number > (m?.issue ?? Infinity) && whose(x.author?.login)).map(x => ({ id: `issue:${x.number}`, kind: t.event, words: `issue #${x.number} opened`, title: x.title, url: x.url, number: x.number }))
  } else if (t.event === 'comment') {
    // a comment whose first line is /laki (and its word, when the task has one), by your gh login or one the task lists:
    // on an issue or a PR, or on a PR's diff lines (a review comment: its file and lines go with it, fenced as its text
    // is). Each kind since its mark (created_at), oldest first, 100 a page, PAGES a tick at most: past that the mark is
    // the last one read and the next tick goes on from there. The first read (no mark) only notes the newest
    type C = { id: number; body?: string; user?: { login?: string }; html_url?: string; issue_url?: string; pull_request_url?: string; created_at?: string; path?: string; diff_hunk?: string }
    const since = async (kind: string, mark?: string) => {
      if (!mark) return gh<C[]>(['api', `repos/{owner}/{repo}/${kind}/comments?sort=created&direction=desc&per_page=100`])
      const all: C[] = []
      for (let page = 1; page <= COMMENT_PAGES; page++) {
        const got = await gh<C[]>(['api', `repos/{owner}/{repo}/${kind}/comments?since=${encodeURIComponent(mark)}&sort=created&direction=asc&per_page=100&page=${page}`])
        all.push(...got)
        if (got.length < 100) break
      }
      return all
    }
    // review comments read apart: one gh can't read (a token without pull requests) leaves the issue comments' as before
    const issueC = await since('issues', m?.comment)
    const reviewC = await since('pulls', m?.reviewComment).catch(e => void log(`scheduled task ${s.id}: its review comments not read: ${firstLine(e)}`))
    const me = await ask('me', () => ghRun(p, 'gh', ['api', 'user', '--jq', '.login'], { timeout: 10000 }).then(r => String(r.stdout).trim().toLowerCase()))
    const who = new Set([me, ...(t.logins ?? [])].filter(Boolean))
    const newest = (cs: C[], was = '') => cs.reduce((a, c) => (c.created_at && c.created_at > a ? c.created_at : a), was)
    marks.comment = newest(issueC, m?.comment)
    marks.reviewComment = reviewC ? newest(reviewC, m?.reviewComment) : m?.reviewComment
    // after its mark, once by seen; a mark '' (none of that kind at the reads before): all of them. No mark: the kind's
    // first read (a task from before review comments were read). ponytail: one made in the mark's second after the read
    // is missed (GitHub's times are to the second)
    const after = (cs: C[], mark: string | undefined, key: (c: C) => string) => (m && mark !== undefined ? cs.filter(c => (c.created_at ?? '') > mark && !seen.has(key(c))) : [])
    const said = (c: C) => (who.has((c.user?.login ?? '').toLowerCase()) ? commentSays(c.body ?? '', t.word) : undefined)
    type V = { title?: string; url?: string; headRefName?: string; isCrossRepository?: boolean }
    // its PR's branch and whether it's a fork's (unread: held, as a fork's); an issue's title
    const view = (n: number, isPr: boolean) => gh<V>([isPr ? 'pr' : 'issue', 'view', String(n), '--json', isPr ? 'title,url,headRefName,isCrossRepository' : 'title,url']).catch(() => undefined)
    const pr = (v: V | undefined) => ({ pr: true, branch: v?.headRefName, ...(v?.isCrossRepository !== false && { fork: true }) })
    for (const c of after(issueC, m?.comment, c => `comment:${c.id}`)) {
      const text = said(c)
      const n = Number(/\/issues\/(\d+)$/.exec(c.issue_url ?? '')?.[1])
      if (text === undefined || !n) continue
      const login = (c.user?.login ?? '').toLowerCase()
      const isPr = /\/pull\/\d+/.test(c.html_url ?? '')
      const v = await view(n, isPr)
      out.push({ id: `comment:${c.id}`, kind: t.event, words: `/laki on ${isPr ? 'PR' : 'issue'} #${n} by ${plain(login) || 'someone'}`, title: v?.title, url: v?.url || c.html_url?.split('#')[0], number: n, by: login, ...(text && { body: text }), ...(isPr && pr(v)) })
    }
    for (const c of after(reviewC ?? [], m?.reviewComment, c => `review:${c.id}`)) {
      const text = said(c)
      const n = Number(/\/pulls\/(\d+)$/.exec(c.pull_request_url ?? '')?.[1])
      if (text === undefined || !n) continue
      const login = (c.user?.login ?? '').toLowerCase()
      const v = await view(n, true)
      out.push({ id: `review:${c.id}`, kind: t.event, words: `/laki on PR #${n}'s diff by ${plain(login) || 'someone'}`, title: v?.title, url: v?.url || c.html_url?.split('#')[0], number: n, by: login, ...(text && { body: text }), ...(c.path && { path: c.path.slice(0, 300) }), ...(c.diff_hunk && { hunk: c.diff_hunk.slice(-HUNK_MAX) }), ...pr(v) })
    }
  } else {
    // a push: the branch's head on origin moved (who pushed isn't known here: by doesn't apply)
    const head = await ask(`head ${branch}`, () => git(p, 'ls-remote', 'origin', `refs/heads/${branch}`).then(o => o.split(/\s/)[0] || ''))
    marks.head = head
    if (head && head !== m?.head) out = [{ id: `push:${head}`, kind: t.event, words: `a push to ${branch} (${head.slice(0, 7)})`, branch }]
  }
  const cur = state.schedules?.find(x => x.id === s.id)
  if (!cur) return { evs: [] }
  const fresh = m ? out.filter(e => !seen.has(e.id)).sort((a, b) => when(a) - when(b)) : [] // the first read: what's there is old news; W118: the oldest first
  cur.marks = marks
  cur.seen = [...(m ? (s.seen ?? []) : out.map(e => e.id)), ...fresh.map(e => e.id)].slice(-SEEN_KEPT)
  return { evs: fresh, left }
}

// a comment's text for its task: undefined unless its first line is /laki (then its word, when the task has one); what
// follows, the rest of the comment ('' when none)
export function commentSays(body: string, word?: string) {
  const m = /^\s*\/laki(?=\s|$)[ \t]*/i.exec(body)
  if (!m) return undefined
  let rest = body.slice(m[0].length)
  if (word) {
    const w = /^([\w-]+)(?=\s|$)[ \t]*/.exec(rest)
    if (w?.[1].toLowerCase() !== word) return undefined
    rest = rest.slice(w[0].length)
  }
  return rest.trim().slice(0, HOOK_BODY)
}

// one event: once per id (seen), a fork's held for your click, then its guards (the gap since its last run, runs a day).
// W111: marked as it's heard, until its row is in the log
async function onEvent(s: Schedule, ev: TaskEventIn, now: number, m = heard(s, ev, now)) {
  try {
    await eventRuns(s, ev, now, m)
  } finally {
    startDone(s.id, m)
  }
}
const heard = (s: Schedule, ev: TaskEventIn, now: number) => startMark(s, { at: now, ev: keptEvent(ev) })
async function eventRuns(s: Schedule, ev: TaskEventIn, now: number, mark: StartMark) {
  const t = s.trigger!
  const base: ScheduleRun = { id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, now), at: now, ok: true, what: '', event: ev.words }
  const gap = (t.gap ?? EVENT_GAP) * 60e3
  // runs a day, held ones too: outsiders' fork PRs can't fill the log or the notifications without end
  // W7 (except: @bots): a bot's routine never hears what a bot's own workspace did (its PR, its push): no loop of bots (before the day's count: never one of its dropped)
  if (s.askBot && ev.branch && state.workspaces.some(w => w.fromBot && w.project === s.project && w.branch === ev.branch)) return void logRun({ ...base, skipped: true, what: `skipped: ${ev.words}, a bot's own workspace (except: @bots)` })
  const day = new Date(now).setHours(0, 0, 0, 0)
  // W49: one put off is counted while it waits and as it runs, never its row that said so; one held past the line isn't
  const today = todayOf(s, now).events + waitingOn(s.again).length
  const most = s.askBot ? Math.min(t.perDay ?? BOT_EVENT_DAY, BOT_EVENT_DAY) : (t.perDay ?? EVENT_DAY)
  if (today >= most) {
    const said = s.askBot && (state.runs ?? []).some(r => r.schedule === s.id && r.skipped && r.at >= day && r.what.startsWith('dropped:'))
    if (s.askBot && !said) botHooks.say?.(s.askBot, `My routine “${titleOf(s)}” heard ${today} events today, its most: I skip the rest until tomorrow.`)
    // W15: its event kept for a click (Run it), the rule's CAPPED_KEPT newest alone; redacted and cut first: state.json keeps it
    return void logRun({ ...base, skipped: true, held: heldOn(s, ev), what: `${s.askBot ? 'dropped' : 'skipped'}: ${ev.words}, ${today} today already (its most)` })
  }
  if (ev.fork) {
    // a fork's PR (or a CI run of one): its text and code are a stranger's, so no agent starts on it until you say;
    // told once a gap at most
    const quiet = !!state.runs?.some(r => r.schedule === s.id && r.held?.fork && !r.skipped && r.at >= day && now - r.at < gap)
    const r = logRun({ ...base, what: `held: ${ev.words}, from a fork: it runs only when you start it`, held: ev })
    log(`scheduled task ${s.id}: ${r.what}`)
    if (!quiet) broadcast({ ev: 'scheduled', run: r.id, project: s.project, state: 'waiting', name: r.name, text: `${r.name}: ${ev.words} is from a fork, held until you start it (Scheduled tasks)` })
    return
  }
  // W51: since a run that started, never a skip or one put off; one starting now is within it. W112: it waits its gap out in
  // the task's line (W49), a run each gap, oldest first; set to hold, or its moment gone by then (stepped away, back): kept
  // as a day limit's is, Run it starts it
  const until = gapEnd(s, now)
  const again = live(s)?.again
  if (until && (t.soon === 'hold' || t.event === 'away' || t.event === 'back'))
    return void logRun({ ...base, skipped: true, held: heldOn(s, ev), what: `skipped: ${ev.words}, ${starts.has(s.id) ? 'as its run starts' : `${Math.round((now - (s.ranAt ?? s.last)!) / 60e3)} min after its last run`} (at least ${t.gap ?? EVENT_GAP} apart)` })
  if (again?.why === 'gap' || (until && !again)) {
    const at = again?.at ?? until
    const starting = at + waitingOn(again).length * gap
    if (defer(live(s)!, base, { at, why: 'gap' }, { event: ev })) Object.assign(base, { retry: starting, what: `waits: ${ev.words}, starts at ${hhmm(starting)} (its runs are at least ${t.gap ?? EVENT_GAP} min apart)` })
    return void logRun(base)
  }
  // W49: the ones before it still start one by one: behind them
  // (W112: too soon as well, with a plan limit, a retry or locked secrets to wait for: their time, in their line)
  const cur = again?.why === 'line' || until ? live(s) : undefined
  if (cur?.again) return void (defer(cur, base, cur.again, { event: ev }) && Object.assign(base, { retry: now, what: `waits its turn: ${ev.words}, behind ${waitingOn(cur.again).length - 1} more` }), logRun(base))
  await runSchedule(s, now, { event: ev, mark })
}
// when a task's gap ends: 0: it has. ranAt: before it was kept, last
function gapEnd(s: Schedule, now: number) {
  const gap = (s.trigger?.gap ?? EVENT_GAP) * 60e3
  const ran = s.ranAt ?? s.last
  return !gap ? 0 : starts.has(s.id) ? now + gap : ran !== undefined && now - ran < gap ? ran + gap : 0
}
// W112: a gap's end: its oldest event's run, the rest a gap on. A run since (your Run now): from that one
async function gapGo(was: Schedule, now: number) {
  const s = live(was) // edited, turned off or deleted while another one started: what waited went with it
  if (s?.again?.why !== 'gap') return
  const until = gapEnd(s, now)
  if (until) return void ((s.again.at = until), save())
  const [w, ...events] = waitingOn(s.again)
  if (events.length) s.again = { at: now + (s.trigger?.gap ?? EVENT_GAP) * 60e3, why: 'gap', events }
  else delete s.again
  if (!w) return void save()
  const mark = startMark(s, { at: now, ev: w.ev, waited: w.run })
  const r = await starting(() => runSchedule(s, now, { late: 'waited its turn', event: w.ev, waited: w.run, mark }))
  const cur = live(s)
  if (r.skipped && cur?.again?.why === 'gap') (cur.again.at = now), save() // nothing started: the next one, at the next tick
}
// a skipped event's, for its row: the task's CAPPED_KEPT newest alone
export function heldOn(s: Schedule, ev: TaskEventIn) {
  for (const r of (state.runs ?? []).filter(r => r.schedule === s.id && r.skipped && r.held).slice(CAPPED_KEPT - 1)) delete r.held
  return keptEvent(ev)
}
// an event kept in state.json: redacted and cut first
const keptEvent = (ev: TaskEventIn) => Object.fromEntries(Object.entries(redactDeep(ev)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, HOOK_BODY) : v])) as TaskEventIn

let eventBusy = false
// a signed webhook (inbound.ts, after its signature, replay and rate checks): each task on it (and on its event, when it
// names one) runs as an event's would, its gap and runs a day kept; a hook of a project's only that project's tasks
export function scheduleHook(name: string, event: string, body: unknown, project?: string, now = clock()) {
  if (safeOn()) return void log(`webhook ${name}: safe mode, no scheduled task starts`) // safe.ts
  const text = (typeof body === 'string' ? body : JSON.stringify(body, null, 1)).slice(0, HOOK_BODY)
  for (const s of state.schedules ?? []) {
    const t = s.trigger
    if (t?.event !== 'webhook' || t.hook !== name || !s.on || s.archived || projectArchived(s.project) || (project && s.project !== project) || (t.hookEvent && t.hookEvent !== event)) continue
    const ev: TaskEventIn = { id: `hook:${name}:${randomUUID().slice(0, 8)}`, kind: 'webhook', words: `webhook ${name}${event ? ` (${event})` : ''}`, ...(text && { body: text }) }
    void onEvent(s, ev, now).catch(e => log(`scheduled task ${s.id}: ${(e as Error).message}`))
  }
}
const HOOK_BODY = 8000 // a webhook's body in the prompt, at most

// #1 away and back: where you are, by the app's presence (main's powerMonitor: every 15 s, as the Mac locks or unlocks,
// and as it wakes, with when it slept): away while locked, asleep or with no input for AWAY_IDLE; back on an unlock or
// a key (after a wake, input since it: a wake nobody touched isn't back). An away task runs once an away, once it has
// lasted its minutes (trigger.away, 10 unset); a back task as you're back from at least that long away, its wait (0 to
// 5 min) later, unless you're away again first. Each one's gap and runs a day, like every event's (onEvent).
// W1: kept in the state as it changes (state.awayState: an away, a back, the last wake, each task already run), so a
// restart (an update, a crash) neither forgets an away under way nor runs its tasks again; one kept over a day ago goes
type Away = { since: number; reason: 'lock' | 'idle' | 'sleep'; ran: Set<string> }
const AWAY_IDLE = 60 // seconds with no input that start an away (a task's own minutes say when it runs)
const AWAY_MIN = 10
const REASON = { lock: 'locked', idle: 'idle', sleep: 'asleep' }
let away: Away | undefined
let back: (Away & { at: number }) | undefined
let woke: number | undefined // the last wake: back needs input after it
let kept: string | undefined // what state.awayState says (undefined: not read yet)
const AWAY_KEEP = 24 * 3600e3
const awaySnap = () => JSON.stringify([away && { since: away.since, reason: away.reason, ran: [...away.ran] }, back && { since: back.since, reason: back.reason, at: back.at, ran: [...back.ran] }, woke])
function awayLoad(now: number) {
  const s = state.awayState
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const of = (x: unknown): Away | undefined => {
    const a = x as Partial<AwayKept> | undefined
    return a && num(a.since) && (a.reason === 'lock' || a.reason === 'idle' || a.reason === 'sleep') ? { since: a.since, reason: a.reason, ran: new Set(Array.isArray(a.ran) ? a.ran.filter(r => typeof r === 'string') : []) } : undefined
  }
  if (s && num(s.saved) && now - s.saved < AWAY_KEEP && s.saved <= now) {
    away = of(s.away)
    const b = of(s.back)
    back = b && num(s.back?.at) ? { ...b, at: s.back.at } : undefined
    woke = num(s.woke) ? s.woke : undefined
  } else if (s) (state.awayState = undefined), save() // a day old, or not one
  kept = awaySnap()
}
function awayKeep(now: number) {
  const snap = awaySnap()
  if (snap === kept && !(state.awayState && now - state.awayState.saved > 3600e3)) return // the same, kept within the hour: a long away isn't a day old while it lasts
  kept = snap
  state.awayState = away || back || woke !== undefined ? { ...(away && { away: { since: away.since, reason: away.reason, ran: [...away.ran] } }), ...(back && { back: { since: back.since, reason: back.reason, at: back.at, ran: [...back.ran] } }), ...(woke !== undefined && { woke }), saved: now } : undefined
  save()
}
export function awayCheck(p: { idle?: unknown; locked?: unknown; slept?: unknown }, now = clock()) {
  if (kept === undefined) awayLoad(now)
  const idle = Math.max(0, Number(p.idle) || 0)
  const locked = p.locked === true
  const slept = typeof p.slept === 'number' && Number.isFinite(p.slept) && p.slept < now ? p.slept : undefined
  if (slept !== undefined) {
    woke = now
    back = undefined
    if (!away) away = { since: slept, reason: 'sleep', ran: new Set() }
    else away.since = Math.min(away.since, slept)
  }
  const touched = !locked && idle < AWAY_IDLE && (woke === undefined || idle * 1000 < now - woke)
  if (!away && !touched) (away = { since: now - idle * 1000, reason: locked ? 'lock' : 'idle', ran: new Set() }), (back = undefined)
  else if (away && touched) (back = { ...away, at: now, ran: new Set() }), (away = undefined), (woke = undefined)
  else if (away) away.since = Math.min(away.since, now - idle * 1000) // its last input, as the idle time says
  if (back && now - back.at > 6 * 60e3) back = undefined // waits are 5 minutes at most
  if (safeOn()) return awayKeep(now)
  for (const s of state.schedules ?? []) {
    const t = s.trigger
    if ((t?.event !== 'away' && t?.event !== 'back') || !s.on || s.archived || projectArchived(s.project)) continue
    const need = (t.away ?? AWAY_MIN) * 60e3
    const a = t.event === 'away' ? away : back
    if (!a || a.ran.has(s.id)) continue
    const end = t.event === 'away' ? now : back!.at
    if (end - a.since < need || (t.event === 'back' && now - back!.at < (t.wait ?? 0) * 60e3)) continue
    a.ran.add(s.id)
    const minutes = Math.round((end - a.since) / 60e3)
    const words = t.event === 'away' ? `you stepped away (${REASON[a.reason]}) ${minutes} min ago` : `you're back after ${minutes} min away (${REASON[a.reason]})`
    const ev: TaskEventIn = { id: `${t.event}:${a.since}`, kind: t.event, words, away: { minutes, since: a.since, reason: a.reason } }
    void onEvent(s, ev, now).catch(e => log(`scheduled task ${s.id}: ${(e as Error).message}`))
  }
  awayKeep(now)
}
// gh's args for a repo named (an SSH host's project: its folder isn't on this Mac): an API path's {owner}/{repo} filled,
// else -R
export const onRepo = (args: string[], repo?: string) => (!repo ? args : args[0] === 'api' ? ['api', args[1].replace('{owner}/{repo}', repo), ...args.slice(2)] : [...args, '-R', repo])
const noRepo = new Set<string>() // host projects whose events can't be read, said once
export async function eventTick(now = clock()) {
  if (safeOn()) return
  const on = (state.schedules ?? []).filter(s => s.trigger && !HEARD.includes(s.trigger.event) && s.on && !s.archived && !projectArchived(s.project)) // a webhook's, away's, back's: heard, not read
  if (!on.length || eventBusy || (await quotaLow(now))) return
  eventBusy = true
  const memo = new Map<string, Promise<unknown>>()
  try {
    for (const s of on) {
      const p = state.projects.find(x => x.id === s.project)
      if (!p || p.kind || p.git === false || (!p.host && !onGitHub(p.path))) continue
      const repo = p.host ? await repoOf(p, now) : undefined // a host's that isn't on GitHub (or is down): not read this tick, said once
      if (p.host && !repo) {
        if (!noRepo.has(p.id)) noRepo.add(p.id), log(`scheduled task ${s.id}: its events not read: ${p.name}'s origin on ${p.host} isn't a GitHub repo, or ${p.host} can't be reached`)
        continue
      }
      noRepo.delete(p.id)
      const ask: Ask = (k, f) => (memo.get(`${p.id} ${k}`) ?? memo.set(`${p.id} ${k}`, f()).get(`${p.id} ${k}`)) as ReturnType<typeof f>
      const read = await eventsOf(s, p, ask, repo).catch(e => void log(`scheduled task ${s.id}: its events not read: ${firstLine(e)}`))
      if (!read) continue
      const { evs, left } = read
      const marks = evs.map(ev => heard(live(s) ?? s, ev, now)) // all of them before the first starts
      save()
      for (const [i, ev] of evs.entries()) {
        const cur = live(s)
        if (!cur?.on || cur.archived) break // turned off by a run before it (T6): their marks went with it
        await onEvent(cur, ev, now, marks[i])
      }
      if (left) logRun({ id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, now), at: now, ok: true, skipped: true, what: left })
    }
  } finally {
    eventBusy = false
  }
}

const DAY_MOST = / today already \(its most\)$/ // W15: a row its runs a day skipped (runs.ts heldSays reads it too)
// a held run (a fork's, one past its runs a day: W15, inside its gap: W51, or its bot couldn't take: W65): started now, as
// you asked (Run it, on its log entry); a fork's stays one, should its bot not take it now: its row says so again
// W112: one that waits in line too, now; drop: it never starts
export async function scheduleRelease(o: { run: string; drop?: boolean }) {
  const its = state.schedules?.find(s => waitingOn(s.again).some(x => x.run && x.run === o.run))
  if (its) {
    if (beginning.has(`${its.id} ${o.run}`)) throw new Error('its run is starting now')
    const w = waitingOn(its.again).find(x => x.run === o.run)!
    const events = waitingOn(its.again).filter(x => x !== w)
    if (events.length) its.again!.events = events
    else delete its.again
    state.runs = state.runs?.filter(x => x.id !== o.run) // its run's entry, or its drop's, says it instead
    const now = clock()
    if (o.drop) return logRun({ id: o.run, schedule: its.id, project: its.project, name: runName(its, now), at: now, ok: true, skipped: true, event: w.ev.words, what: `skipped: ${w.ev.words}, dropped (you asked)` })
    save()
    changed()
    return runSchedule(its, clock(), { event: w.ev, asked: true, late: 'you started it' })
  }
  if (o.drop) throw new Error(`no waiting run ${o.run}`)
  const r = state.runs?.find(x => x.id === o.run && x.held)
  if (!r) throw new Error(`no held run ${o.run}`)
  const s = findSchedule(r.schedule)
  if (s.archived) throw new Error('this task is archived: restore it first')
  const ev = r.held!
  const today = todayOf(s, Math.max(clock(), r.at))
  if (eventRun(r) && r.at >= today.day) today.events-- // W52: its run is counted instead
  state.runs = state.runs!.filter(x => x !== r) // its run's entry says it instead (one event, one entry)
  save()
  changed()
  return runSchedule(s, clock(), { event: ev, asked: true, late: ev.fork ? 'you started it, from a fork' : DAY_MOST.test(r.what) ? 'you started it, past its runs a day' : 'you started it' })
}

export const runName = (s: Schedule, at: number) => stamp(s.name || (s.widget && !s.prompt ? `${widgetName(s.widget)}: ${s.action ?? 'fetch'}` : s.prompt.split(/\s+/).slice(0, 6).join(' ')), at)

// W52: what a task's conditions and its runs a day read, kept on the task: the log is every task's, cut to RUNS_KEPT
const agentRun = (r: ScheduleRun) => r.ok && !r.skipped && !!r.tab
const eventRun = (r: ScheduleRun) => !!r.event && !r.skipped && r.retry === undefined && (!r.held || !!r.held.fork) // W49: one put off counts as it waits and as it runs, not its row; one held past the line doesn't
const afterRun = (r: ScheduleRun) => !!r.after && !r.skipped
export function todayOf(s: Schedule, now: number) {
  const day = new Date(now).setHours(0, 0, 0, 0)
  if (s.today && now < s.today.day) return { day, events: 0, after: 0 } // a run begun before midnight, logged after it: none of today's, whose count stays
  const rows = s.today ? [] : (state.runs ?? []).filter(r => r.schedule === s.id && r.at >= day) // one saved before: the log's, once
  if (!s.today || s.today.day < day) s.today = { day, events: rows.filter(eventRun).length, after: rows.filter(afterRun).length }
  return s.today
}
// the log's cut (RUNS_KEPT), the oldest skips first, then the oldest of any; each task's newest RUNS_EACH, what's held for
// a click, what runs and what waits for you stay (an answer ends its run, W114). ponytail: 50 past it at most (held, under
// way), the oldest go then
const RUNS_EACH = 5
export function trimRuns(all: ScheduleRun[], most = RUNS_KEPT) {
  const over = all.length - most
  if (over <= 0) return all
  const n = new Map<string, number>()
  const newest = new Set(all.filter(r => (n.set(r.schedule, (n.get(r.schedule) ?? 0) + 1), n.get(r.schedule)! <= RUNS_EACH)))
  const gone = new Set<ScheduleRun>()
  for (const may of [(r: ScheduleRun) => r.skipped && !newest.has(r), (r: ScheduleRun) => !newest.has(r), () => true])
    for (let i = all.length - 1; i > 0 && gone.size < over; i--) if (!gone.has(all[i]) && !all[i].held && !underWay(all[i]) && may(all[i])) gone.add(all[i])
  return all.filter(r => !gone.has(r)).slice(0, most + 50)
}
export const logRun = (r: ScheduleRun) => {
  const s = state.schedules?.find(x => x.id === r.schedule)
  if (s) {
    if (eventRun(r)) todayOf(s, r.at).events++
    if (afterRun(r)) todayOf(s, r.at).after++
    if (agentRun(r)) s.agentAt = r.at
  }
  state.runs = trimRuns([r, ...(state.runs ?? [])])
  save()
  changed()
  return r
}

// same's workspace: the one its first run made, while it's there and not archived; sameMaking: tasks whose run is
// making it now (a second run meanwhile is skipped, not a second workspace)
const sameOf = (s: Schedule) => (s.sameWs ? state.workspaces.find(w => w.id === s.sameWs && !w.archived) : undefined)
const sameMaking = new Set<string>()

// ---------- T6: a run that failed. Transient (the network, a fetch, a lock, busy): tried again once, 5 minutes on; the
// rest not. Failed runs in a row (an agent that ended on an error too; one waiting for you doesn't count, nor a skip or a
// Run now) turn the task off at FAILS_OFF, told once (a notification, a phone push); the page shows it on top, with Fix
const RETRY_MS = 5 * 60e3
const FAILS_OFF = 3
const TRANSIENT = /\.lock'?: File exists|is locked|\bbusy\b|try again/i // or the network's (netFail)
// the form's field to fix (Fix on the page)
const fieldOf = (why: string) => (/\bbase\b/i.test(why) ? 'base' : /extension/i.test(why) ? 'widget' : /workflow/i.test(why) ? 'workflow' : /preset|pick an agent/i.test(why) ? 'preset' : /workspace|is archived|isn't in/i.test(why) ? 'ws' : undefined)
const live = (s: Schedule) => state.schedules?.find(x => x.id === s.id)
// on, or a once task that's due (scheduleTick turns it off as it runs): one that may still try again or wait for a reset
const going = (s: Schedule) => !s.archived && (s.on || (!!s.rule.once && !s.next))
function failedRun(s: Schedule, why: string) {
  const cur = live(s)
  if (!cur?.on) return
  cur.fails = (cur.fails ?? 0) + 1
  if (cur.fails < FAILS_OFF) return void save()
  turnedOff(cur, `it failed ${FAILS_OFF} times in a row`, why, fieldOf(why))
}
// a task Laki turns off: why and the field to fix on the page, told once
function turnedOff(cur: Schedule, short: string, why: string, field?: string) {
  Object.assign(cur, { on: false, next: undefined, pausedWhy: why.slice(0, 300), ...(field && { pausedField: field }) })
  dropWaiting(cur, 'turned off'), delete cur.catchup, delete cur.starting
  save()
  changed()
  const name = cur.name ?? runName(cur, clock())
  log(`scheduled task ${cur.id}: off, ${short}: ${why}`)
  broadcast({ ev: 'scheduled', project: cur.project, state: 'failed', name, text: `${name} is off: ${short} (${why})` })
  flowPhone(name, undefined, `is off: ${short}`, why, 'Scheduled')
}
const goodRun = (s: Schedule) => (cur => cur?.fails && (delete cur.fails, save()))(live(s))
// a start's end (not Run now's: you saw it): good, a retry waiting, or one more failure
// W49: a run put off (its plan limit, a retry, locked secrets): when and why on its task, and the event it was for in line
// there, once (one put off again, waited, keeps its place). Past EVENTS_WAIT the event stays on its log row, held (Run it);
// false then
type Again = NonNullable<Schedule['again']>
const EVENTS_WAIT = 20
const waitingOn = (a?: Again) => a?.events ?? (a?.event ? [{ run: '', ev: a.event }] : [])
function defer(cur: Schedule, r: ScheduleRun, again: Omit<Again, 'event' | 'events'>, o: { event?: TaskEventIn; waited?: string }): boolean {
  const events = [...waitingOn(cur.again)]
  const full = events.length >= EVENTS_WAIT
  if (o.event && !events.some(x => x.run === o.waited)) {
    if (o.waited) events.unshift({ run: o.waited, ev: keptEvent(o.event) }) // its place: the first
    else if (full) r.held = keptEvent(o.event), (r.what = `${r.ok ? o.event.words : r.what}: held, ${EVENTS_WAIT} events wait already`)
    else events.push({ run: r.id, ev: keptEvent(o.event) })
  }
  const { event: _, events: _e, ...a } = again as Again
  cur.again = { ...a, ...(events.length && { events }) }
  return !r.held
}
// the task's off, edited or archived: what waited goes, its events said in the log
function dropWaiting(s: Schedule, why: string) {
  const n = waitingOn(s.again).length
  delete s.again
  if (!n) return
  const now = clock()
  const what = `skipped: ${n} waiting event${n === 1 ? '' : 's'} dropped (${why})`
  log(`scheduled task ${s.id}: ${what}`)
  logRun({ id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, now), at: now, ok: true, skipped: true, what })
}
// what waited, its time come: the run, or the oldest event's, then the rest one by one while there's a place (why line:
// lineTick goes on with them as a run ends, and after a restart). An event leaves the line as its run is logged: one
// whose start the daemon died in starts again
const beginning = new Set<string>()
async function againGo(s: Schedule, now: number, late: string) {
  for (;;) {
    const cur = live(s)
    if (!cur?.again) return
    const [w] = waitingOn(cur.again)
    if (!w) {
      delete cur.again
      const mark = startMark(cur, { at: now, late })
      return void (await runSchedule(cur, now, { again: true, late, mark }))
    }
    const key = `${s.id} ${w.run}`
    if (beginning.has(key)) return // its start is under way: that one goes on with the rest
    beginning.add(key)
    cur.again = { at: now, why: 'line', late, events: waitingOn(cur.again) }
    const mark = startMark(cur, { at: now, ev: w.ev, waited: w.run })
    try {
      await starting(() => runSchedule(cur, now, { again: true, late, event: w.ev, waited: w.run, mark }))
    } finally {
      beginning.delete(key)
    }
    const then = live(s)
    if (then?.again?.why !== 'line') return // put off again, turned off or edited
    then.again.events = waitingOn(then.again).filter(x => x.run !== w.run)
    if (!then.again.events.length) delete then.again
    save()
    if (!then.again || full(now)) return
  }
}

function settle(s: Schedule, r: ScheduleRun, o: { asked?: boolean; again?: boolean; event?: TaskEventIn }, now: number) {
  if (o.asked) return
  if (r.ok) return void (r.state === 'done' && goodRun(s))
  if (r.what.startsWith('skipped:')) return
  const cur = live(s)
  if (cur && going(cur) && !o.again && (TRANSIENT.test(r.what) || netFail(r.what))) {
    if (defer(cur, r, { at: now + RETRY_MS, why: 'retry' }, o)) r.what += ` (it tries again at ${hhmm((r.retry = now + RETRY_MS))})`
    return
  }
  failedRun(s, r.what)
}

// the plan limit of a task's agent (LIMIT_AGENTS': usage.ts), reached now: its reset
const usageOf = async (preset: string, now: number) => {
  const agent = presetNamed(preset)?.agent ?? preset
  const account = accountFor({ preset: agent } as Tab, presetNamed(preset)?.account) ?? HOME_ACCOUNT // its tab's, now (one removed since: the agent's own)
  const [u] = await usage(state.settings?.usage, usageWho().filter(x => x.agent === agent && x.account === account), now, statusLimits).catch(() => []) // R4: the agent's own numbers too
  return u && !u.error ? u : undefined
}
// A131: a bot's backend's too (botHold.ts planLook)
export const planReset = async (preset: string, now: number) => (await limitOf({ preset }, now))?.reset
async function limitOf(s: Pick<Schedule, 'preset'>, now: number) {
  const agent = presetNamed(s.preset)?.agent ?? s.preset
  if (!LIMIT_AGENTS.includes(agent)) return
  const u = await usageOf(s.preset, now)
  const at = state.settings?.usageAt ?? USAGE_AT
  if (!u?.windows.some(w => !w.note && w.resets && w.used >= at)) return
  const reset = resetOf(u.windows, at)
  return reset !== undefined && reset > now ? { reset, agent } : undefined
}
// how late a deferred start may be: before its next time, and that day's catchUntil when it has one
const deadline = (s: Schedule, now: number) => Math.min(s.next ?? now + 12 * 3600e3, s.catchUntil === undefined ? Infinity : (d => (d.setHours(0, s.catchUntil!, 0, 0) <= now ? d.setDate(d.getDate() + 1) : d.getTime()))(new Date(now)))

// ---------- T5: a task's run workspaces (a new one each run): past keep, its older ones archived as each new one starts,
// oldest first, only those with nothing to lose: clean (wsArchive's ifClean: nothing uncommitted, no submodule or ignored
// work), no open PR, not pinned, no agent working or asking; the rest kept and counted (the row says so). Archive, never
// delete: the branch stays, Restore brings it back, its log entry still links to it
const KEEP = 5
const working = (w: Workspace) => tabsOf(w.id).some(t => t.kind === 'agent' && (['running', 'waiting'].includes(tabStatus(t.id)) || !!t.queue?.length)) // R183: a message still queued: an archive drops it
const keeps = (w: Workspace) => !!w.pinned || prOf(w.id)?.state === 'OPEN' || working(w) || !!state.runs?.some(r => r.goesOn && r.ws === w.id)
const archiveRun = (w: Workspace, why: string) =>
  wsArchive(w.id, { ifClean: true }).then(
    held => (held ? false : (wsLog(w, `archived: ${why}`), true)),
    e => (log(`scheduled run ${w.id} not archived: ${firstLine(e)}`), wsLog(w, `not archived (${why}): ${firstLine(e)}`), false),
  )
const tidying = new Map<string, Promise<void>>() // a task's tidy at a time: two runs starting together don't archive one twice
const keepTidy = (s: Schedule) => {
  const p = (tidying.get(s.id) ?? Promise.resolve()).catch(() => {}).then(() => tidy(s)) // the one before failing doesn't skip this one
  tidying.set(s.id, p)
  return p.finally(() => tidying.get(s.id) === p && tidying.delete(s.id))
}
async function tidy(s: Schedule) {
  const keep = s.keep ?? KEEP
  if (s.ws !== 'new' || s.workflow || s.widget || !keep) return
  const mine = state.workspaces.filter(w => w.schedule === s.id && !w.archived && w.kind === 'worktree').sort((a, b) => b.created - a.created)
  let kept = 0
  for (const w of mine.slice(keep).reverse()) if (!w.archived && (keeps(w) || !(await archiveRun(w, `its scheduled task keeps its last ${keep} runs`)))) kept++
  const cur = live(s)
  if (!cur || (cur.kept ?? 0) === kept) return
  if (kept) cur.kept = kept
  else delete cur.kept
  save()
  changed()
}
// a run whose agent ended with nothing to show (no diff against its base, nothing uncommitted, no PR): archived (emptyGone)
async function emptyGone(r: ScheduleRun, d: { files: number; dirty?: number } | null) {
  const s = state.schedules?.find(x => x.id === r.schedule)
  const w = state.workspaces.find(x => x.id === r.ws)
  if (!s || s.ws !== 'new' || s.emptyGone === false || s.workflow || s.widget || !w || w.archived || w.schedule !== s.id || w.kind !== 'worktree') return
  if (!d || d.files || d.dirty || w.pinned || prOf(w.id) || working(w)) return
  if (!(await archiveRun(w, 'its scheduled run changed nothing'))) return
  r.what += ' · archived: it changed nothing'
  save()
  changed()
}

// S77: the mode its agent starts in, on both ways a run starts one: under the ceiling (its profile's mode too), and none at
// all when its agent would still be above it (its profile's flags win), nor one that never asks for a task a bot made
export function startPerm(s: Schedule): string | undefined {
  s.perm = permClamp(s.perm, `scheduled task ${s.id}`) // A85: stored lower where it was above
  const perm = runPerm(s.preset, s.perm, `scheduled task ${s.id}`)
  if ((state.settings?.agentPermMax || s.fromBot) && startsAskless({ preset: s.preset, perm })) throw new Error(s.fromBot ? `a bot can't start an agent ${askless()}: the user starts it` : `not started: its agent runs ${askless()}`)
  return perm
}

// W44: what keeps a run out of a live tab of its profile (undefined: nothing): a mode, model or effort its task names and the
// tab hasn't (a mode Laki can't read isn't the one named), or a mode above the ceiling
function unlike(s: Schedule, t: Tab): string | undefined {
  const pr = presetOf(t)
  const mode = modeNow(t)
  const want = permClamp(s.perm, `scheduled task ${s.id}`)
  if ((want && mode !== want) || !withinCeiling(mode, state.settings?.agentPermMax)) return 'mode'
  if (s.model && s.model !== (t.model ?? pr?.model)) return 'model'
  if (s.effort && s.effort !== (t.effort ?? pr?.effort)) return 'effort'
}

// R173: what a run was given, for its one second start. ponytail: in memory: after a restart the task's own words, stamped
// again, and none for an event's or a check's (theirs are gone)
const sentText = new Map<string, string>()
export const runPrompt = (s: Schedule, r: ScheduleRun) => sentText.get(r.id) ?? (r.event || /\{\{(check|event)/.test(s.prompt) ? undefined : fillAway(stamp(s.prompt, r.at)))
// a run's words to its bot, as a routine's or an event's; R103: kept over a restart
export function askBotRun(r: ScheduleRun, b: { id: string }, prompt: string) {
  const s = state.schedules?.find(x => x.id === r.schedule)
  const id = r.id
  botHooks.ask!(b.id, `[Routine: ${s?.name ? stamp(s.name, r.at) : r.name}]\n${prompt}`, () => botRunBegan(id), { origin: r.event ? 'an event' : 'a routine', memo: { kind: 'routine', ref: r.schedule, label: s?.name || r.name } }, { run: id }).then(
    a => botEnded(id, a.text, againstErr(a), a.cost, a.asks),
    e => botEnded(id, undefined, e),
  )
}

// one run: a new workspace with the agent and the prompt, or the prompt to the workspace's agent. asked: Run now (its
// condition isn't checked: you asked); late: a catch-up's words (T2), before what it did
type RunOpts = { asked?: boolean; late?: string; event?: TaskEventIn; again?: boolean; waited?: string /* W49: its event's place in line */; mark?: StartMark /* W111 */ }
const starts = new Map<string, number>() // W51: the tasks a run of which is being started now, and how many
export async function runSchedule(s: Schedule, now = clock(), o: RunOpts = {}): Promise<ScheduleRun> {
  starts.set(s.id, (starts.get(s.id) ?? 0) + 1)
  try {
    return await startRun(s, now, o)
  } finally {
    const n = starts.get(s.id)! - 1
    n ? starts.set(s.id, n) : starts.delete(s.id)
    startDone(s.id, o.mark) // no await since its row was logged: one save
  }
}
async function startRun(s: Schedule, now: number, o: RunOpts): Promise<ScheduleRun> {
  s = state.schedules?.find(x => x.id === s.id) ?? s // scheduleSet replaces a task: the current one
  safeSeen({ kind: 'task', id: s.id, name: s.name || s.id })
  const r: ScheduleRun = { id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, now), at: now, ok: true, what: '', ...(o.event && { event: o.event.words }), ...(o.asked && { asked: true }), ...(s.after && s.afterRun && !o.asked && { after: s.afterRun }) }
  let check = ''
  let found = '' // what its check printed
  let head: string | undefined
  s.ranAt ??= s.last ?? 0 // W51: one saved before it was kept: its last, once
  s.agentAt ??= state.runs?.find(x => x.schedule === s.id && agentRun(x))?.at ?? s.last ?? 0 // W52: the log's, once
  s.last = now
  try {
    if (projectArchived(s.project)) throw new Error(`${s.project} is archived: bring it back to run its tasks`)
    if (s.askBot) {
      const b = state.bots?.find(x => x.id === s.askBot)
      const why = b ? (botHooks.may ? botHooks.may(s.askBot) : 'Bots are off') ?? (s.action === TIDY_ACTION && b.never ? 'Never ask me is on, and Tidy memory always asks you first' : undefined) ?? (h => h && `its last run waits still: ${h}`)(botHooks.held?.(s.askBot, { schedule: s.id })) : 'its bot is gone'
      if (why) {
        // W65: its event kept for a click, as a day limit's is: Run it, once the bot may
        Object.assign(r, { skipped: true, what: `skipped: ${why}`, ...(o.event && { held: heldOn(s, o.event) }) })
        log(`scheduled task ${s.id}: ${r.what}`)
        return logRun(r)
      }
    }
    // R70: its own PRs open (the workspaces its runs made, a workflow's too: W46, as the PR scan last saw them: no gh call of its own) at
    // openPr or more: this run waits for review, a skip and a log line, never a failure; Run now runs anyway
    const open = s.openPr && !o.asked ? state.workspaces.filter(w => (w.schedule === s.id || w.flowTask === s.id) && prOf(w.id)?.state === 'OPEN').length : 0
    if (s.openPr && open >= s.openPr) {
      Object.assign(r, { skipped: true, what: `skipped: ${open} of its PRs open (${s.openPr} at most), waiting for review` })
      log(`scheduled task ${s.id}: ${r.what}`)
      return logRun(r)
    }
    if (s.onlyIf && !s.widget && !s.workflow && !s.askBot && !o.asked) {
      const c = await onlyIfCheck(s, now)
      if (c.fail) throw new Error(c.fail)
      // a plan limit condition: started at the reset, once, when that's before its next time (not a failure); after it, skipped
      // ponytail: checked again at the reset only (a window's use only grows until then)
      const cur = c.wait && !o.again && c.wait <= deadline(s, now) ? live(s) : undefined
      if (cur) {
        if (defer(cur, r, { at: c.wait!, why: 'limit' }, o)) Object.assign(r, { retry: c.wait, what: `waiting for the plan limit, until ${hhmm(c.wait!)}` })
        return logRun(r)
      }
      if (c.skip) {
        Object.assign(r, { skipped: true, what: `skipped: ${c.skip}` })
        log(`scheduled task ${s.id}: ${r.what}`)
        return logRun(r)
      }
      ;({ check, head } = c)
    }
    // T6: its agent at its plan limit: started as it resets, if that's before its next time; else skipped
    const limit = !s.widget && !s.workflow && !s.askBot && !o.asked ? await limitOf(s, now) : undefined
    if (limit) {
      const cur = live(s)
      if (limit.reset > deadline(s, now) || !cur) return logRun(Object.assign(r, { skipped: true, what: 'skipped: plan limit (it resets after its next time)' }))
      if (defer(cur, r, { at: limit.reset, why: 'limit' }, o)) Object.assign(r, { retry: limit.reset, what: `deferred: ${limit.agent}'s plan limit, it starts at ${hhmm(limit.reset)} as it resets` })
      return logRun(r)
    }
    const pre = [o.late, o.event?.words].filter(Boolean).join(', ') // a catch-up's, a retry's; T4: the event that started it
    if (pre) r.what = `${pre}: `
    // its env's secrets still locked (keychain.ts: wrapped, no window to unwrap them): it waits for them (secretsBack
    // starts it as a window unwraps them), and says so; Run now, and a task set to run without them (noSecrets), runs
    // without. Names only, never a value. While it waits, each time that passes is counted (again.missed: Needs you's row)
    const missing = lockedFor(s)
    const cur = missing.length && !o.asked && !s.noSecrets ? live(s) : undefined
    if (cur) {
      lockedNotice(`Scheduled task "${s.name || s.id}" is waiting`, missing)
      const was = cur.again?.why === 'secret' ? cur.again : undefined
      if (defer(cur, r, { at: 0, why: 'secret', since: was?.since ?? now, missed: (was?.missed ?? 0) + 1, names: missing }, o)) Object.assign(r, { retry: 0, what: `waiting for locked secrets${s.askBot ? ` (${missing.map(n => secretLabel(n, undefined, state.bots)).join(', ')})` : ''} (open Laki or allow in Settings › Security › With Laki closed)` })
      return logRun(r)
    }
    lockedNotice(`Scheduled task "${s.name || s.id}" ran without them`, missing)
    if (live(s)?.again?.why === 'secret' && !waitingOn(live(s)!.again).length) delete live(s)!.again // this run starts: one still waiting for them is it (events in line each have theirs)
    if (s.check) {
      const c = await checkRun(s)
      if (c.code !== undefined) r.check = { code: c.code, out: c.out.slice(0, CHECK_KEPT) }
      if (c.moved) {
        const cur = live(s)
        if (cur?.on) turnedOff(cur, 'its check changed', movedWords(c.moved), 'check')
        return logRun(Object.assign(r, { ok: false, what: `${movedWords(c.moved)}: look at it and trust it, then it runs again` }))
      }
      if (c.fail) throw new Error(c.fail)
      if (c.skip) {
        Object.assign(r, { skipped: true, what: `skipped: ${c.skip}` })
        log(`scheduled task ${s.id}: ${r.what}`)
        return logRun(r)
      }
      found = c.out
    }
  } catch (e) {
    Object.assign(r, { ok: false, what: (e as Error).message })
    settle(s, r, o, now)
    widgetEvent('schedule.ran', { task: { id: s.id, name: s.name ?? runName(s, now) }, ok: r.ok, what: r.what }, r.ws)
    logRun(r)
    if (!r.skipped && !/^skipped\b/.test(r.what)) reportRun(r) // #5: a start that failed goes too (a skip says nothing)
    afterEnded(r) // T9: a failed start is an end (any)
    return r
  }
  const stamped = stamp(s.prompt.replaceAll('{{check}}', check), now)
  const prompt = fillCheck(o.event ? fillEvent(stamped, o.event) : fillAway(stamped).replace(/\{\{event\.\w+\}\}/g, ''), found) // Run now on an event's task: none
  const late = r.what
  // a /laki comment on a PR: the PR's workspace (one linked to it, else a new one on its branch), for a task whose runs
  // go to a workspace; reply: its agent's answer goes back to the issue or PR as its turn ends
  const prUrl = o.event?.kind === 'comment' && o.event.pr && (s.ws === 'new' || s.ws === 'same') ? plain(o.event.url) : ''
  const prWs = prUrl ? state.workspaces.find(w => w.project === s.project && !w.archived && w.prUrl === prUrl) : undefined
  if (o.event?.kind === 'comment' && o.event.number && s.trigger?.reply) r.reply = o.event.number
  try {
    if (s.askBot) {
      // a bot: its chat asked (as your message would be, so it follows its workspaces again), queued behind its work;
      // the run ends with its answer (botEnded), the answer's first line its result
      const b = state.bots!.find(x => x.id === s.askBot)!
      Object.assign(r, { bot: b.id, state: 'running' })
      r.what = `asked ${b.name}`
      const id = r.id
      if (s.action === TIDY_ACTION) {
        // W5: Tidy memory: one tool-free call over its learned lines, a plan card for your Yes, no turn of its chat
        r.what = `Tidy memory of ${b.name}`
        botHooks.tidy!(b.id).then(
          a => botEnded(id, a),
          e => botEnded(id, undefined, e),
        )
      } else
      // W7: on an event, its turn's origin says so (not the user's message), what came with it fenced as data (fillEvent)
      askBotRun(r, b, prompt)
    } else if (s.widget) {
      // an extension: fetched, or one of its actions run (on ones only)
      if (s.action && o.mark) (o.mark.ran = true), save(), await saveFlush() // W111: said first, on disk: an action cut off isn't done again
      const u = await widgetUse({ id: s.widget, action: s.action, arg: prompt || undefined, ws: ['new', 'local', 'local-new', 'same'].includes(s.ws) ? undefined : s.ws }, 'schedule', `scheduled task ${s.name ?? s.id}`)
      if (!u.ok) throw new Error(u.error ?? `${u.name} failed`)
      Object.assign(r, { state: 'done', endedAt: clock() }) // T1: its end is now
      r.what = s.action ? `ran ${u.name}'s ${s.action}${u.out?.trim() ? `: ${u.out.trim().split('\n').pop()!.slice(0, 120)}` : ''}` : `fetched ${u.name}`
    } else if (s.workflow) {
      // a workflow's run, unless the last one this task started is still going
      const going = state.flows?.find(f => !FLOW_ENDED.includes(f.status) && f.workflow === s.workflow && f.source === (s.source ?? 'yours') && f.project === s.project && f.trigger === `schedule ${s.id}`)
      if (going) {
        // W25: a skip, not a failure: no red row, no failed count, no schedule.ran for what watches for failures
        Object.assign(r, { skipped: true, active: going.id, what: `skipped: its last run (${going.id}) is still going` })
        log(`scheduled task ${s.id}: ${r.what}`)
        return logRun(r)
      }
      if (!flowHooks.start || !flowsOn(state.settings)) throw new Error('Workflows are off: Settings › General › Pages')
      const run = await flowHooks.start({ workflow: s.workflow, source: s.source, project: s.project, task: prompt, trigger: `schedule ${s.id}`, ...(s.tz && { tz: s.tz }), ...(found && { check: cutOut(found) }) })
      Object.assign(r, { ws: run.ws, flow: run.id, state: 'running' }) // T1: its end, scheduleFlowEnded
      r.what = `${run.status === 'queued' ? 'queued' : 'started'} a run of ${s.workflow} (${run.id})` // past its at once: it waits its turn
    } else if (!prWs && (s.ws === 'new' || s.ws === 'local-new' || (s.ws === 'same' && !sameOf(s)))) {
      // a new worktree, or a new session in the folder: either way a row of its own in the sidebar (same: its first
      // run's, or one after its workspace was archived or deleted; the runs after go there)
      const title = wsTitle(s, now)
      // its base branch gone: wsNew refuses it, so the run fails and says so (never off another branch)
      const perm = startPerm(s)
      if (s.ws === 'same' && sameMaking.has(s.id)) throw new Error('skipped: its first run is still making its workspace')
      if (s.ws === 'same') sameMaking.add(s.id)
      const pr = o.event?.kind.startsWith('pr.') && plain(o.event.url) // T4: a PR's event: the PR is its workspace's link
      const onPr = s.ws !== 'local-new' && prUrl // a /laki comment on a PR: a worktree on its branch
      const ws = await wsNew({ project: s.project, schedule: s.id, preset: s.preset, prompt, name: title, vars: true, model: s.model, effort: s.effort, perm, ...(s.ws !== 'local-new' && s.base && { base: s.base }), ...(s.ws !== 'local-new' && s.noSetup && { noSetup: true }), ...(s.ws === 'local-new' && { local: true, another: true }), ...(onPr ? { pr: onPr } : pr && { linked: pr, guessed: true }), ...(o.event && { outside: true }) }).finally(() => sameMaking.delete(s.id))
      // on the task as it is now: one edited while its workspace was made is another object (scheduleSet replaces it), and
      // one moved elsewhere meanwhile takes none
      const cur = state.schedules?.find(x => x.id === s.id)
      if (s.ws === 'same' && cur?.ws === 'same' && cur.project === s.project && !cur.workflow && !cur.widget) cur.sameWs = ws.id
      // told apart in the sidebar, as its id is: Check 05-10-k3x9 (an hourly 'Check {{DD-MM}}'), with the id's tail
      const taken = (n: string) => state.workspaces.some(w => w !== ws && !w.archived && (w.name || w.id) === n)
      const own = ws.id.startsWith(`${slug(title)}-`) ? ws.id.slice(slug(title).length) : ''
      let name = taken(title) ? title + (own || `-${tail()}`) : title
      while (taken(name)) name = `${title}-${tail()}`
      ws.name = name
      save()
      changed()
      r.ws = ws.id
      r.tab = tabsOf(ws.id).find(t => t.kind === 'agent')?.id
      r.what = `started in a new ${s.ws === 'local-new' ? 'session in its folder' : 'workspace'}, ${ws.id}${s.base ? `, off ${ws.base}` : ''}${s.ws === 'same' ? ': its next runs go there too' : ''}`
    } else {
      // its folder: the project's local workspace, made the first time (no worktree, no agent of its own)
      const ws = prWs ?? (s.ws === 'local' ? await wsNew({ project: s.project, local: true, preset: 'none' }) : s.ws === 'same' ? sameOf(s)! : s.ws === 'parent' ? parentWs(s) : findWs(s.ws)) // T9's parent: the run it ran after; a /laki comment's PR: its workspace
      if (ws.archived) throw new Error(`${ws.id} is archived`)
      r.ws = ws.id
      if (s.fresh) freshTidy(s, ws.id)
      const its = s.fresh ? [] : tabsOf(ws.id).filter(t => t.kind === 'agent' && (t.profile ?? t.preset) === s.preset && isLive(t))
      const live = its.find(t => !unlike(s, t))
      if (live) {
        r.tab = live.id
        if (o.event && tracked(live)) r.what = gatherTo(live, r, o.event.words, prompt) // events that come together: one message
        else {
          const text = varsIn(live, prompt)
          const sent = send({ target: live.id, text, whenIdle: tracked(live) })
          r.given = { at: Date.now(), key: textKey(text) } // sent straight too: one put back in the queue (its agent gone, a restart before its Enter) is unsent again
          r.what = 'queued' in sent ? `queued for its tab, ${live.name} (it was working)` : `sent to its tab, ${live.name}`
        }
      } else {
        const t = addTab(ws.id, { preset: s.preset, prompt, vars: true, model: s.model, effort: s.effort, perm: startPerm(s) }) // A82, A83, S77
        if (s.fresh) (t.schedule = s.id), save()
        r.tab = t.id
        r.what = `started ${s.fresh ? 'fresh ' : ''}in a new tab, ${t.name}${its.length ? ` (${its[0].name} there has another ${unlike(s, its[0])})` : ''}`
      }
    }
    // a new tab's prompt that waits in its queue (typed in once its agent is ready): unsent till then
    if (r.tab && !r.given) (q => q && (r.given = { at: Date.now(), key: textKey(q) }))(state.tabs.find(t => t.id === r.tab)?.queue?.[0])
    // R8: over a spend cap (cap.ts): its prompt is in its tab's queue, typed in as the cap lifts; said first, not a failure
    if (r.tab && r.ws && capOver(r.ws)) r.what = `waits: over ${dayOver() ? "today's spend cap" : "its workspace's spend cap"} (${r.what})`
    if (r.tab && s.maxUsd) r.cost0 = tabCost(r.tab)
    if (r.tab) r.state = 'running' // T1: filled in as its turns end (runEnded)
    if (r.tab || (r.bot && s.action !== TIDY_ACTION)) sentText.set(r.id, prompt), startSent(r) // R173
    if (head && r.tab) s.lastHead = head // T3 commits: the next run waits for newer ones
    ;(live(s) ?? s).ranAt = now // W51: something started
  } catch (e) {
    r.ok = false
    r.what = (e as Error).message
    if (s.widget) Object.assign(r, { state: 'failed', endedAt: clock() })
  }
  settle(s, r, o, now)
  const ended = !r.ok || r.state !== 'running' // T9: a failed start (afterEnded skips a skip and one trying again), an extension's run
  if (late) r.what = late + r.what
  widgetEvent('schedule.ran', { task: { id: s.id, name: s.name ?? runName(s, now) }, ok: r.ok, what: r.what }, r.ws)
  logRun(r)
  if (ended) afterEnded(r)
  if (r.ok && r.ws && s.ws !== 'local-new' && !s.workflow && !s.widget) void keepTidy(s).catch(e => log(`scheduled task ${s.id}: ${firstLine(e)}`)) // T5
  return r
}

// Start fresh: before a run opens its tab, this task's older ones past keepTabs (unset: 3, the new one counted; 0: all
// kept) close, the oldest first (one whose agent ended too), but never one you typed in, messaged or answered
// (Tab.userTouched), one at work or asking, or one of another task
export const KEEP_TABS = 3
export function freshTidy(s: Schedule, ws: string) {
  const keep = s.keepTabs ?? KEEP_TABS
  if (!keep) return
  const mine = tabsOf(ws).filter(t => t.schedule === s.id)
  for (const t of mine.slice(0, Math.max(0, mine.length - (keep - 1))))
    if (!t.userTouched && ['idle', 'exited'].includes(tabStatus(t.id)) && !t.queue?.length && !state.runs?.some(r => r.goesOn && r.tab === t.id)) {
      log(`scheduled task ${s.id}: its old tab ${t.id} closed (keep ${keep})`)
      closeTab(t.id)
    }
}

export function scheduleRun(id: string) {
  const s = findSchedule(id)
  if (s.archived) throw new Error('this task is archived: restore it to run it (Archived, at the bottom of Scheduled tasks)') // archived ones never run
  return runSchedule(s, clock(), { asked: true })
}

// ---------- a workspace's agent started later (wsNew startAt)

export const pendingView = (p: Pending): PendingView => ({ at: p.at, limit: p.limit, failed: p.failed, prompt: p.prompt?.trim().split('\n')[0].slice(0, 200), agent: p.preset })

// every 30 s and as the daemon starts (tests pass `now`): each workspace whose agent waits, started once its time has
// come; a limit one's time is its account's reset (usage, kept 5 minutes), read again each tick until it has passed
// (then it starts: a reset moves on as it's reached). Usage not known: the next tick
let pendingBusy = false
export async function pendingTick(now = clock()) {
  if (safeOn()) return
  if (pendingBusy) return
  pendingBusy = true
  try {
    for (const w of state.workspaces.filter(x => x.pending && !x.archived && !x.pending.failed && !projectArchived(x.project))) { // an archived project's: once it's back (late)
      const p = w.pending!
      if (p.limit && !(p.at !== undefined && p.at <= now)) {
        const u = await usageOf(p.preset, now)
        const at = u ? resetOf(u.windows, state.settings?.usageAt ?? USAGE_AT) : undefined
        if (at !== undefined && at !== p.at && w.pending === p) (p.at = at), save(), changed()
      }
      if (p.at !== undefined && p.at <= now && w.pending === p) startPending(w, now)
    }
  } finally {
    pendingBusy = false
  }
}

// its agent now, as wsNew would have started it; a late one (the daemon was down) says so. One that fails stays, with
// why (Start now tries again). asked: Start now's (no notification: you started it; a failure is thrown to it, the time
// kept)
export function startPending(w: Workspace, now = clock(), asked = false) {
  const p = w.pending!
  const late = p.at !== undefined && now - p.at > 90_000 ? p.at : undefined
  try {
    const t = addTab(w.id, { preset: p.preset, cmd: p.cmd, prompt: p.prompt, model: p.model, effort: p.effort, perm: p.perm, fast: p.fast, subagents: p.subagents, sandbox: p.sandbox, vars: p.vars, agent: p.agent, account: p.account })
    if (p.permFrom) t.permFrom = p.permFrom // #6: its lead's mode, said in its tip
    delete w.pending
    wsLog(w, asked ? `${t.name} started now (Start now)` : late ? `${t.name} started late, was due ${new Date(late).toLocaleString()}` : `${t.name} started, as it was scheduled`)
    if (!asked) broadcast({ ev: 'started', ws: w.id, tab: t.id, name: w.name || w.id, agent: t.name, late })
    return t
  } catch (e) {
    const why = String((e as Error).message ?? e)
    wsLog(w, `its agent didn't start: ${why}`)
    if (asked) throw e // Start now's: said where it was asked, and still due at its time
    p.failed = why
  } finally {
    save()
    changed()
  }
}

// every 30 s (tests pass `now`): what's due runs, what's long overdue is missed (logged, or a catch-up waits: T2); then
// the next time; then one catch-up waiting, if any (several that woke together go a tick, 30 s, apart)
export async function scheduleTick(now = clock()) {
  if (safeOn()) return // safe mode: due ones wait until you turn everything on (safe.ts)
  botHooks.tick?.(now) // Bots' check-ins due (botWork.ts)
  // every due one moves on first: a tick while a run is still starting (a worktree takes a while) doesn't start it again
  const spread = spreadOf(state.schedules ?? []) // by their due times, before they move on
  const due = (state.schedules ?? []).filter(s => s.on && !s.archived && s.next !== undefined && s.next <= now).map(s => ({ s, at: s.next!, m: startMark(s, { at: s.next! }) }))
  const left = startsLeft() // W111: what the daemon before was starting
  for (const { s } of due) {
    s.next = s.rule.once ? undefined : nextRun(s.rule, now)
    if (s.rule.once) s.on = false
  }
  if (due.length) save(), changed()
  startTick() // R173
  timeTick(now) // T8: a run past its time limit stopped, its place given to one waiting
  await lineTick(now)
  const gap = Math.max(0, state.settings?.scheduleStagger ?? 0) * 60e3 // T8: a project's tasks due together, this far apart
  const per = new Map<string, number>() // a project's due ones this tick so far
  for (const d of [...left.filter(x => !x.m.ev).map(x => ({ ...x, at: x.m.at })), ...due]) {
    const s = d.s
    const logged = () => startDone(s.id, d.m)
    let at = d.at
    if (!state.schedules?.some(x => x.id === s.id)) continue // deleted while an earlier one started
    if (s.skip !== undefined && at >= s.skip - SKIP_SLACK) {
      const asked = at <= s.skip + SKIP_SLACK // this one: skipped, never caught up; a later one: the skip went stale (its time changed)
      delete s.skip
      save()
      if (asked) {
        logRun({ id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, at), at, ok: true, skipped: true, what: 'skipped (you asked)' })
        const after = s.rule.once ? undefined : nextRun(s.rule, at) // the Mac asleep past the one after too: that one as usual (caught up)
        if (after === undefined || after > now) {
          logged()
          continue
        }
        at = d.m.at = after
      }
    }
    const late = d.m.late ?? (d.m.again ? `after a restart (due ${hhmm(at)})` : undefined)
    if (now - (d.m.again ? Math.max(at, d.m.since) : at) > MISSED_AFTER) missed(s, at, now), logged() // one that waited in line: late since its start
    else if (s.widget) void runSchedule(s, now, { late, mark: d.m }) // a fetch may take minutes (an AI source's): the rest don't wait for it
    else {
      if (s.queued !== undefined) lineSkip(s) // its last one still waits at this one's time: skipped, this one waits instead
      const from = d.m.again ? undefined : spread.get(s.id)
      if (from && from > now) {
        inLine(s, at, from), logged()
        continue
      }
      const k = per.get(s.project) ?? 0
      per.set(s.project, k + 1)
      if (gap && k) inLine(s, at, now + k * gap), logged()
      else if (full(now)) inLine(s, at), logged()
      else await starting(() => runSchedule(s, now, { late, mark: d.m }))
    }
  }
  for (const { s, m } of left.filter(x => x.m.ev)) {
    const cur = live(s) // its mark gone: deleted, off or archived while an earlier one started
    if (cur?.trigger && cur.starting?.some(x => x.id === m.id)) await onEvent(cur, m.ev!, now, m)
    else startDone(s.id, m)
  }
  // T6: a retry (5 minutes after a transient failure) or a start at a plan limit's reset, when due
  for (const s of (state.schedules ?? []).filter(x => x.again && !['secret', 'line'].includes(x.again.why) && x.again.at <= now && going(x))) if (s.again?.why === 'gap') await gapGo(s, now); else await againGo(s, now, s.again?.why === 'limit' ? 'its plan limit reset' : 'tried again')
  await catchTick(now)
}

// the Keychain secrets a task's run would get that are still locked (keychain.ts: wrapped, no window to unwrap them):
// Settings' env, its project's, the outbound proxy's. Names only
const needed = (s: Schedule) => s.askBot ? (s.vaultUsed?.length ? (botHooks.locked?.(s.askBot, s.vaultUsed) ?? []) : []) /* W119: what its runs used of its bot's vault; a bot's ask has no env */ : keysLocked().filter(n => /^env:(?!project:)/.test(n) || n.startsWith(`env:project:${s.project}:`) || n === 'proxy:out')
const lockedFor = (s: Schedule) => (wrapping() ? [] : needed(s)) // a window that wraps: it unwraps them (as it connects)
// a run that waited for locked secrets (why secret): started once a window has unwrapped all it needs (each unwrap
// tells: the first of several isn't enough), before its next time (past it, the tick's run of that time waits instead)
export async function secretsBack(now = clock()) {
  if (safeOn()) return
  for (const s of (state.schedules ?? []).filter(x => x.again?.why === 'secret' && going(x) && deadline(x, now) > now && !needed(x).length)) await againGo(s, now, 'its secrets unlocked')
}
onKeys(() => void secretsBack().catch(e => log(`schedule: ${(e as Error).message}`)))

// ---------- T8: a run's time limit and the runs going at once
// its agent's working time (sample: only while its tab is running, never a wait for you; a step past STEP is the Mac
// asleep, not counted), past its task's maxMinutes (unset: settings.scheduleMaxMinutes, 60; 0: none): the turn is
// interrupted as Stop does (Esc: the chat stays, to resume), the run is 'stopped' and told. A workflow's: its own budget
const MAX_MINUTES = 60
const STEP = 2 * 60e3
const count = (n: unknown, d: number) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : d) // a setting as a client sent it
const maxOf = (r: ScheduleRun) => (s => s?.maxMinutes ?? count(state.settings?.scheduleMaxMinutes, MAX_MINUTES))(state.schedules?.find(x => x.id === r.schedule))
// a tab whose queue holds something is on a turn before the run's prompt (queued for its tab: yours, say): not the run's
// time, and never Esc'd for it
// C25: a run's own spend, against its task's maxUsd: its tab's cost (an unpriced model's at a guess, A88) less what it was
// as the run's own turn began (cost0: taken again while its prompt waits behind another turn, and as its first turn starts)
const tabCost = (id: string) => (t => (t && (meterRead(t), goalCost(meterView(t).usage))) || undefined)(state.tabs.find(x => x.id === id))
const maxUsdOf = (r: ScheduleRun) => state.schedules?.find(x => x.id === r.schedule)?.maxUsd
function costBegins(tab: Tab) {
  for (const r of state.runs ?? []) if (r.tab === tab.id && r.state === 'running' && r.spent === undefined && maxUsdOf(r) && delivered(r)) r.cost0 = tabCost(tab.id)
}
// why it's over it (undefined: it isn't); no cost known after a while at work: said once on its row, never stopped
const COST_LATE = 2 * 60e3
function overUsd(r: ScheduleRun): { said: string; cost: number } | undefined {
  const max = maxUsdOf(r)
  if (!max) return
  const cost = tabCost(r.tab!)
  if (!delivered(r)) return void (r.cost0 = cost)
  if (cost === undefined) {
    if (!r.noCost && (r.spent ?? 0) >= COST_LATE) (r.noCost = true), (r.what += ` (its $${max} limit can't be checked: its agent's cost isn't known)`), log(`scheduled run ${r.id}: its $${max} limit can't be checked, no cost known`), save(), changed()
    return
  }
  if (cost < (r.cost0 ?? 0)) r.cost0 = 0 // its chat started over (/clear)
  const spent = cost - (r.cost0 ?? 0)
  return spent >= max ? { said: `spend limit $${max}`, cost: Math.round(spent * 1e4) / 1e4 } : undefined
}
const delivered = (r: ScheduleRun) => !state.tabs.find(t => t.id === r.tab)?.queue?.length
function sample(r: ScheduleRun, now: number) {
  const from = r.clock ?? r.at
  if (r.tab && tabStatus(r.tab) === 'running' && delivered(r) && now > from && now - from <= STEP) r.spent = (r.spent ?? 0) + (now - from)
  r.clock = Math.max(now, from)
}
const timed = (r: ScheduleRun, now: number) => !!r.tab && !r.flow && (r.state === 'running' || r.state === 'waiting') && recent(r, now)
// R127: a run stopped at its limit while its agent waited for you (Esc would have answered it): Esc'd once you answered
// and its turn goes on. The mark goes with that turn (its end, the next one's start: a prompt of yours is yours)
const runStop = (r: ScheduleRun, said: string) => stopTurn(r.tab!, `the scheduled task${(s => (s?.name ? ` “${s.name}”` : ''))(state.schedules?.find(x => x.id === r.schedule))}: its ${said}`) // LIMITS
const escLaterOf = (tab: string) => (state.runs ?? []).filter(r => r.escLater && r.tab === tab)
export const limitUp = (tab: string) => escLaterOf(tab)[0]?.said
const escDrop = (tab: Tab) => { for (const r of escLaterOf(tab.id)) delete r.escLater, save() }
function escTick() {
  for (const r of (state.runs ?? []).filter(x => x.escLater)) {
    const st = state.tabs.some(t => t.id === r.tab) ? tabStatus(r.tab!) : 'exited'
    if (st === 'waiting' || (st === 'running' && !delivered(r))) continue
    if (st === 'running') runStop(r, r.said ?? 'time limit'), log(`scheduled run ${r.id} (${r.tab}): answered after its ${r.said}: stopped`)
    delete r.escLater
    save()
  }
}
const askSince = new Map<string, number>() // a bot's run that waits for you now: since when (a restart ends that wait)
function timeTick(now: number) {
  escTick()
  let stopped = goesOnTick(now)
  for (const r of (state.runs ?? []).filter(x => timed(x, now))) {
    if (!underWay(r)) continue // stopped with a sibling, just now
    sample(r, now) // saved with the next save (a restart's stale clock: one step not counted)
    const max = maxOf(r)
    const late = !!max && (r.spent ?? 0) >= max * 60e3
    const over = late ? { said: `time limit ${max} min` } : overUsd(r)
    if (!over) continue
    if (tabStatus(r.tab!) === 'running' && delivered(r)) runStop(r, `${over.said}${'cost' in over ? `, $${over.cost.toFixed(2)} spent` : ''}`)
    else if (tabStatus(r.tab!) === 'waiting' && delivered(r)) r.escLater = true // a wait isn't Esc'd: Esc would answer it
    const was = r.state
    const ended = { state: 'stopped' as const, endedAt: clock(), said: over.said }
    const others = siblings(r) // their turn is the one stopped: no end of it will come for them
    for (const x of [r, ...others]) Object.assign(x, ended)
    if ('cost' in over) r.cost = over.cost
    log(`scheduled run ${r.id} (${r.tab}): stopped, its ${over.said}`)
    ranTold(r, was, true)
    for (const x of oneEach([r, ...others])) afterEnded(x) // T9
    stopped = true
  }
  // a bot's: from its ask's start (waiting for its chat not counted), its ask stopped
  const asked = (state.runs ?? []).filter(x => x.bot && x.askAt && x.state === 'running' && now - x.askAt < OUTCOME_MS)
  for (const id of askSince.keys()) if (!asked.some(r => r.id === id)) askSince.delete(id)
  for (const r of asked) {
    const max = maxOf(r)
    // W113: nor the Mac's sleep, nor its wait for your answer (a card in its chat), seen at each tick
    const since = botHooks.waits?.(r.bot!) ? (askSince.get(r.id) ?? (askSince.set(r.id, now), now)) : undefined
    if (since === undefined && askSince.has(r.id)) (r.askWait = (r.askWait ?? 0) + awake(askSince.get(r.id)!, now)), askSince.delete(r.id), save()
    if (!max || awake(r.askAt!, now) - (r.askWait ?? 0) - (since === undefined ? 0 : awake(since, now)) < max * 60e3) continue
    Object.assign(r, { state: 'stopped', endedAt: clock(), said: `time limit ${max} min` })
    botHooks.stop?.(r.bot!, r.id)
    ranTold(r, 'running', true)
    afterEnded(r)
    stopped = true
  }
  if (stopped) save(), changed()
}
// settings.scheduleSpread (minutes; unset: 0, off): the tasks due at the same minute start up to that far apart, in the
// list's order, the first on the minute (n of them over N minutes: the k-th k·N/n minutes on, whole minutes), so their
// agents and worktrees don't all start together; an important one keeps its minute and isn't counted, nor an
// extension's fetch. Its start: in line (notBefore) until then; the view's starts says it ahead (schedulesView)
export function spreadOf(tasks: Schedule[], mins = count(state.settings?.scheduleSpread, 0)): Map<string, number> {
  const out = new Map<string, number>()
  if (!mins) return out
  const by = new Map<number, Schedule[]>()
  for (const s of tasks)
    if (s.on && !s.archived && s.next !== undefined && !s.important && !s.widget) (k => by.set(k, [...(by.get(k) ?? []), s]))(Math.floor(s.next / 60e3))
  for (const g of by.values())
    g.forEach((s, k) => {
      const off = Math.floor((k * mins) / g.length) * 60e3
      if (off) out.set(s.id, s.next! + off)
    })
  return out
}
// (W49, W111: the events in line and the starts under way stay here)
export const schedulesView = (list = state.schedules) => (m => list?.map(s => (m.has(s.id) || waitingOn(s.again).length || s.starting ? { ...s, starting: undefined, ...(m.has(s.id) && { starts: m.get(s.id) }), ...(s.again && { again: { ...s.again, event: undefined, events: undefined, runs: waitingOn(s.again).map(x => x.run) } }) } : s)))(spreadOf(list ?? []))
// settings.scheduleStagger (minutes; unset: 0): a project's tasks due in one tick go that far apart, in line until
// then (notBefore), the first at once. At most settings.scheduleAtOnce (unset: 2; 0: no cap) runs going at once: an agent's while its run is running (one
// waiting for you, or whose agent was seen working and is idle now, a hand's Esc: not), a workflow's until it ends. A due
// one past it waits its turn (queued: its due time), the oldest first, as one ends (lineTick: a run's end, each tick);
// one still waiting at its task's next time is skipped. Run now, a retry and a catch-up don't wait; an extension's fetch
// isn't counted (it ends at once)
const AT_ONCE = 2
const capOf = () => count(state.settings?.scheduleAtOnce, AT_ONCE)
let begun = 0 // starts under way (a worktree takes a while): counted before their run's in the log
const starting = async <T>(f: () => Promise<T>) => {
  begun++
  try {
    return await f()
  } finally {
    begun--
  }
}
const holds = (r: ScheduleRun, now: number) =>
  r.state === 'running' && recent(r, now) && !(r.goesOn && !r.goesOn.on) && (r.flow ? !!state.flows?.some(f => f.id === r.flow && !FLOW_ENDED.includes(f.status)) : !!r.tab && state.tabs.some(t => t.id === r.tab) && !(tabStatus(r.tab) === 'idle' && r.spent))
function full(now: number) {
  const cap = capOf()
  return cap > 0 && (state.runs ?? []).filter(r => holds(r, now)).length + begun >= cap
}
function inLine(s: Schedule, at: number, notBefore?: number) {
  s.queued = at
  if (notBefore) s.notBefore = notBefore
  else delete s.notBefore
  log(`scheduled task ${s.id}: waits its turn (${notBefore ? `spread or staggered, until ${hhmm(notBefore)}` : `${capOf()} going at once`})`)
  save()
  changed()
}
function lineSkip(s: Schedule) {
  logRun({ id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, s.queued!), at: s.queued!, ok: true, skipped: true, what: `skipped: queue (${capOf()} were going until its next time)` })
  delete s.queued, delete s.notBefore
}
let lineBusy = false
async function lineTick(now = clock()) {
  if (lineBusy || safeOn()) return
  lineBusy = true
  try {
    for (const s of (state.schedules ?? []).filter(x => x.queued !== undefined).sort((a, b) => a.queued! - b.queued!)) {
      if (!going(s)) {
        delete s.queued, delete s.notBefore
        save()
        continue
      }
      if (s.notBefore && now < s.notBefore) continue // staggered: its project's first one goes first
      if (full(now)) break
      const at = s.queued!
      const why = s.notBefore ? 'spread or staggered' : 'waited its turn' // notBefore: settings.scheduleSpread's or scheduleStagger's
      delete s.queued, delete s.notBefore
      const late = `${why} (due ${hhmm(at)})`
      const mark = startMark(s, { at, late })
      await starting(() => runSchedule(s, now, { late, mark }))
    }
    for (const s of (state.schedules ?? []).filter(x => x.again?.why === 'line' && going(x) && !startLeft(x))) if (!full(now)) await againGo(s, now, s.again?.late ?? 'waited its turn') // W49
  } finally {
    lineBusy = false
  }
}
const lineNext = () => void lineTick().catch(e => log(`scheduled tasks: ${firstLine(e)}`))

// T2: a task that catches up: a rule of at most 2 times a day (every N minutes or hours: no), unless it says
const catches = (s: Schedule) => (s.missed ?? (Math.max(...partsOf(s.rule).map(p => p.times.length)) <= 2 ? 'catchup' : 'skip')) === 'catchup'
export const hhmm = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
const missedRun = (s: Schedule, at: number, why: string) => logRun({ id: randomUUID().slice(0, 8), schedule: s.id, project: s.project, name: runName(s, at), at, ok: false, what: `missed: ${why}` })
// W47: past its catch-up's time: a task that runs once never will by itself, so you're told, as of a failed run
function missedLate(s: Schedule, at: number, until: number) {
  const why = `the Mac woke after ${hhmm(until)}`
  const r = missedRun(s, at, why)
  if (!s.rule.once) return
  broadcast({ ev: 'scheduled', run: r.id, project: s.project, state: 'failed', name: r.name, text: `${r.name} didn't run: ${why}. It was to run once: run it now or give it a new time` })
  flowPhone(r.name, undefined, "didn't run", why, 'Scheduled')
}
// a due time the Mac slept through: its latest one (the ones before it only logged) waits to run, before catchUntil (that
// day's, after the due time) or the task's next time; past that, or a task that skips: missed
function missed(s: Schedule, at: number, now: number) {
  if (!catches(s)) return void missedRun(s, at, "the Mac was asleep or Laki wasn't running")
  let latest = at
  for (let t = nextRun(s.rule, at), n = 0; t !== undefined && t <= now && n < 1000; t = nextRun(s.rule, t), n++) latest = t
  const day = new Date(latest)
  if (s.catchUntil !== undefined) day.setHours(0, s.catchUntil, 0, 0)
  if (s.catchUntil !== undefined && day.getTime() <= latest) day.setDate(day.getDate() + 1)
  const until = s.catchUntil !== undefined ? day.getTime() : (s.next ?? latest + 12 * 3600e3)
  if (now >= until) return missedLate(s, latest, until)
  s.catchup = { due: latest, until }
  save()
  changed()
}
// one a tick: the oldest catch-up waiting runs (one past its time: missed; a once task's too, off since it came due: going); on a battery under 20% (pmset's, the
// Mac's only) only one whose task says so (onLowBattery), the others wait
async function catchTick(now: number) {
  const waiting = (state.schedules ?? []).filter(s => s.catchup && going(s)).sort((a, b) => a.catchup!.due - b.catchup!.due)
  for (const s of waiting.filter(x => now >= x.catchup!.until)) missedLate(s, s.catchup!.due, s.catchup!.until), delete s.catchup
  if (!waiting.some(x => x.catchup)) return
  const low = await lowBattery() // the next tick looks again, until its time is up
  const s = waiting.find(x => x.catchup && (x.onLowBattery || !low))
  if (!s) return
  const at = s.catchup!.due
  delete s.catchup
  const late = `after wake (due ${hhmm(at)})`
  const mark = startMark(s, { at, late })
  await runSchedule(s, now, { late, mark })
}

// a /laki comment's run, its task's reply on: its agent's last answer posted to the issue or PR, once, by your gh
// (secrets' shapes masked), through the outbox (R361): gh may have posted and still timed out, so its end says whose it
// is, and a second try looks for that among the issue's comments first
function replyOn(r: ScheduleRun, text?: string) {
  const n = r.reply!
  delete r.reply
  save()
  const body = redact(text?.trim() ?? '').slice(0, 4000)
  if (r.project && body) outboxAdd({ id: r.id, kind: 'github', to: `${r.project}#${n}`, where: { project: r.project, n: String(n), schedule: r.schedule }, text: body })
}
const runOf = (id: string) => state.runs?.find(x => x.id === id)
const owes = (id: string, owed?: ScheduleRun['owed']) => {
  const r = runOf(id)
  if (!r || JSON.stringify(r.owed) === JSON.stringify(owed)) return
  if (owed) r.owed = owed
  else delete r.owed
  save(), changed()
}
outboxKind('github', {
  wanted: o => state.projects.some(p => p.id === o.where.project) && !!state.schedules?.some(s => s.id === o.where.schedule),
  async send(o) {
    const p = state.projects.find(x => x.id === o.where.project)!
    const n = Number(o.where.n)
    const repo = p.host ? await repoOf(p, clock()) : undefined // an SSH host's: by its repo, from this Mac
    if (p.host && !repo) return owes(o.id, { n }), { again: `${p.name}'s GitHub repo not known` }
    const mark = `<!-- laki:${o.id} -->`
    const at = `repos/{owner}/{repo}/issues/${n}/comments`
    const gh = async (args: string[]) => (args = onRepo(args, repo), ghCount(args), String((await ghRun(p, 'gh', args, { cwd: repo ? homedir() : p.path, timeout: 30000 })).stdout))
    try {
      if (o.tries === 1 || !(await gh(['api', `${at}?per_page=100&since=${new Date((o.first ?? o.made) - 10 * 60_000).toISOString()}`])).includes(mark)) await gh(['api', at, '-f', `body=${o.text}\n\n${mark}`])
      log(`scheduled task ${o.where.schedule}: replied on #${n}`)
      return owes(o.id), 'sent'
    } catch (e) {
      const why = firstLine(e)
      const code = Number(/\bHTTP (\d{3})\b/.exec(String((e as { stderr?: unknown }).stderr ?? ''))?.[1]) // never its message: that has the command, the answer's own words in it
      if (outEnds(code) && !/rate limit/i.test(why)) return { end: why }
      return owes(o.id, { n }), { again: why }
    }
  },
  told: o => {
    owes(o.id, { n: Number(o.where.n), why: o.failed })
    void Promise.resolve(alertShow({ title: `The answer on #${o.where.n} wasn't posted`, text: `${runOf(o.id)?.name ?? 'A scheduled task'}: ${o.failed}. Schedules, its run: Post it, or Copy.` }, 'notice', 'Laki')).catch(e => log(`outbox: no notice (${(e as Error).message})`))
  },
})
// R361: an answer not posted: its text (Copy), and post (the user's alone): again now
export function replyOwed(o: { run?: unknown; post?: unknown }) {
  const r = outboxRow(String(o.run))
  if (r?.kind !== 'github') throw new Error('that answer is gone: it was posted, or its task was deleted')
  if (o.post === true) owes(r.id, { n: Number(r.where.n) }), outboxAgain(r)
  return { text: r.text }
}

// ---------- T1: how a run ended: its tab's turns (core's turnEnds, turnWaits), the first day after it started; each
// end again (it resumed, it ended again). A workflow's: its run's end (scheduleFlowEnded); an extension's: at once
const OUTCOME_MS = 24 * 3600e3
const recent = (r: ScheduleRun, now: number) => now - Math.max(r.at, r.goesOn?.at ?? 0) < OUTCOME_MS // one that goes on: a day from then (a weekly limit's reset may be days off)
// Events that come together for one agent's tab (a review's comments, a failed check, a push: its tasks on events) go
// to it as one message: held GATHER_MS from the first, then typed in, or queued while it works or asks; one still
// waiting in its queue takes the ones after it (one queued row, "n events: …"). Their runs end with its turn (runEnded):
// R33: they share a gatherId (the first one's id), kept with them, so a restart between loses none
const GATHER_MS = Number(process.env.LAKI_GATHER_MS) || 3000
type Gathered = { items: { words: string; text: string }[]; runs: ScheduleRun[]; text?: string; timer?: ReturnType<typeof setTimeout> }
const gathered = new Map<string, Gathered>() // ponytail: in memory: one queued before a restart takes no more
// R33: a burst's message stays readable: the first EVENTS_FULL in whole, EVENTS_MAX of text at most (the first one
// whatever its size, never cut: its event's words are fenced), the rest by their words
const EVENTS_FULL = 15
const EVENTS_MAX = 24 << 10
export function eventsText(items: Gathered['items']) {
  if (items.length === 1) return items[0].text
  const full: string[] = []
  let size = 0
  for (const [i, x] of items.slice(0, EVENTS_FULL).entries()) {
    const t = `## ${i + 1}. ${x.words}\n\n${x.text}`
    size += Buffer.byteLength(t)
    if (i && size > EVENTS_MAX) break
    full.push(t)
  }
  const words = (l: Gathered['items']) => (w => (w.length > 2000 ? `${w.slice(0, 2000)}…` : w))(l.map(x => x.words).join('; '))
  const rest = items.slice(full.length)
  return `${items.length} events: ${words(items.slice(0, full.length))}${rest.length ? `; …and ${rest.length} more` : ''}\n\nThey came in together; each one below. Handle them as one piece of work.\n\n${full.join('\n\n')}${rest.length ? `\n\n…and ${rest.length} more event${rest.length === 1 ? '' : 's'}: ${words(rest)}` : ''}`
}
function gatherTo(tab: Tab, r: ScheduleRun, words: string, prompt: string): string {
  const item = { words, text: varsIn(tab, prompt) } // its {{branch}}… now: a queued message isn't filled in again
  r.given = { at: Date.now() } // now, not as it's typed in: it may join a queued one after the turn before ended
  const g = gathered.get(tab.id)
  const at = g?.text ? (tab.queue?.lastIndexOf(g.text) ?? -1) : -1 // still waiting in its queue (not typed in, not taken out)
  if (g && (g.timer || at >= 0)) {
    g.items.push(item)
    g.runs.push(r)
    for (const x of g.runs) x.gatherId = g.runs[0].id
    if (at >= 0) (tab.queue![at] = g.text = eventsText(g.items)), givenAs(g), save(), changed()
    return `with ${g.items.length - 1} other event${g.items.length === 2 ? '' : 's'} in one message to its tab, ${tab.name}${at >= 0 ? ' (queued: it was working)' : ''}`
  }
  const n: Gathered = { items: [item], runs: [r] }
  gathered.set(tab.id, n)
  n.timer = setTimeout(() => {
    delete n.timer
    const text = eventsText(n.items)
    try {
      if ('queued' in send({ target: tab.id, text, whenIdle: true })) (n.text = text), givenAs(n), save()
      else gathered.delete(tab.id) // typed in: the next ones are a message of their own
    } catch (e) {
      gathered.delete(tab.id)
      const said = (e as Error).message
      const lost = n.runs.filter(x => x.state === 'running')
      for (const x of lost) Object.assign(x, { ok: false, state: 'failed', endedAt: clock(), what: `not sent to its tab: ${said}` })
      // one send failed: one failure a task, or three events would turn it off (FAILS_OFF)
      for (const x of oneEach(lost)) {
        ranTold(x, 'running')
        ;(s => s && failedRun(s, x.what))(state.schedules?.find(y => y.id === x.schedule))
        afterEnded(x) // T9: as a failed start's
      }
      log(`schedule: ${n.items.length} event${n.items.length === 1 ? '' : 's'} for ${tab.name}: not sent: ${said}`)
      save(), changed()
    }
  }, GATHER_MS)
  n.timer.unref?.()
  return `to its tab, ${tab.name}, with any events in the next ${GATHER_MS / 1000} s as one message`
}
// how a run's message stands in its tab's queue, kept with the run: a restart finds it there (R178). A hash: the words may be
// an event's, long, and the runs are in every view
const textKey = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12)
const givenAs = (g: Gathered) => { for (const x of g.runs) if (x.endedAt === undefined) x.given = { at: x.given?.at ?? Date.now(), key: textKey(g.text!) } }
// a run whose message is still held (a gathered one's window) or waiting in its tab's queue: a turn that ends now isn't its
export const unsent = (r: ScheduleRun) => {
  const g = r.tab ? gathered.get(r.tab) : undefined
  const its = g?.runs.some(x => x.id === r.id) ? g : undefined
  if (its?.timer) return true
  const queue = state.tabs.find(t => t.id === r.tab)?.queue ?? []
  if (its?.text) return queue.includes(its.text)
  const kept = r.given?.key
  const n = kept ? queue.filter(t => textKey(t) === kept).length : 0
  // a task's prompt is often the same each time: n of it wait, the newest n runs' (the queue goes oldest first)
  const key = (x: ScheduleRun) => x.gatherId ?? x.id // events in one message: one of the queue's
  return n > 0 && [...new Set(state.runs!.filter(x => x.tab === r.tab && x.given?.key === kept).map(key))].slice(0, n).includes(key(r))
}
// the daemon stopping: each message still held goes to its tab's queue (state.json), typed in as it's free after the start
export function gatherFlush() {
  for (const [id, g] of gathered) {
    if (!g.timer) continue
    clearTimeout(g.timer)
    delete g.timer
    const tab = state.tabs.find(t => t.id === id)
    g.text = eventsText(g.items)
    if (tab) tab.queue = [...(tab.queue ?? []), g.text]
    givenAs(g) // R178: theirs still after the start
  }
  gathered.clear()
  save()
}
// R178: the runs of tabs that can't finish them any more: archived, deleted or closed by you (stopped), its agent's process
// gone or Laki restarted (failed): ended with why, told like every end, their places given to ones waiting
export function runTabGone(tabs: readonly string[], why: string, how: 'stopped' | 'failed' = 'stopped') {
  const its = (state.runs ?? []).filter(r => r.tab && tabs.includes(r.tab) && underWay(r) && !(how === 'failed' && unsent(r))) // one still in its tab's queue goes as the tab is up again
  if (!its.length) return
  const was = new Map(its.map(r => [r.id, r.state]))
  for (const r of its) {
    const g = r.goesOn?.on ? undefined : r.goesOn // W48: cut off at a limit or an error, nothing of it begun since: that's what failed it
    if (r.start?.is === 'working') delete r.start
    delete r.goesOn, delete r.given, sentText.delete(r.id)
    Object.assign(r, { state: g ? 'failed' : how, endedAt: clock(), said: g ? `${why} after ${cutBy(g)}` : why })
  }
  log(`scheduled run${its.length === 1 ? '' : 's'} ${its.map(r => r.id).join(', ')}: ${how}: ${why}`)
  save(), changed()
  for (const r of oneEach(its)) ranTold(r, was.get(r.id)), afterEnded(r)
  lineNext()
}
// as the daemon starts, its tabs restored: a run under way whose tab is gone, archived or came back as a new process with
// its prompt not waiting there: no turn of its goes on. One in a terminal that lived (adopted) goes on; one whose turn Risk
// Hold held ends as you say (turns.ts restoreHeldTurns)
export function runsBack() {
  const live = (r: ScheduleRun) => {
    const t = state.tabs.find(x => x.id === r.tab)
    return !!t && !state.workspaces.find(w => w.id === t.workspace)?.archived && (adopted.has(t.id) || unsent(r) || !!r.goesOn || !!t.riskHeld)
  }
  const over = (state.runs ?? []).filter(r => r.tab && !r.flow && underWay(r) && !live(r)).map(r => r.tab!)
  if (over.length) runTabGone(over, 'Laki restarted during its turn', 'failed')
}
const runOfTab = (tab: string, but?: (r: ScheduleRun) => boolean, now = clock()) => state.runs?.find(r => r.tab === tab && r.state !== undefined && recent(r, now) && !unsent(r) && !but?.(r))
const underWay = (r: ScheduleRun) => r.state === 'running' || r.state === 'waiting'
// the other runs whose events went in its message, still under way; and runs, the first of each task: what's counted,
// told or started once however many of a task's runs were in one message
const siblings = (r: ScheduleRun) => (r.gatherId ? (state.runs ?? []).filter(x => x !== r && x.gatherId === r.gatherId && underWay(x)) : [])
const oneEach = (runs: ScheduleRun[]) => runs.filter((x, i) => runs.findIndex(y => y.schedule === x.schedule) === i)
// W48: a run whose turn Laki continues itself (a plan limit's reset, settings.continueOnError) hasn't ended: it stays
// running, goesOn on it, with no report, no failure counted and none of the tasks waiting on it started, till a turn of its
// tab ends; its place goes meanwhile. The tab closed, or nothing begun GOES_LATE after its time: failed (each tick, so
// through a restart)
const GOES_LATE = 10 * 60e3
const cutBy = (g: { why: string }) => (g.why === 'limit' ? 'its plan limit' : 'an API error')
function goesOnTick(now: number) {
  let some = false
  for (const r of (state.runs ?? []).filter(x => x.goesOn && x.state === 'running')) {
    if (!underWay(r)) continue // settled with a sibling, just now
    const g = r.goesOn!
    const gone = !state.tabs.some(t => t.id === r.tab) || tabStatus(r.tab!) === 'exited'
    if (!gone && !g.on && tabStatus(r.tab!) === 'running') (g.on = true), (some = true)
    // it went on and you stopped it (Esc ends no turn): a day after, it holds its tab and workspace no more, nothing told
    if (!gone && g.on && !recent(r, now) && tabStatus(r.tab!) === 'idle') {
      for (const x of [r, ...siblings(r)]) Object.assign(x, { state: 'stopped', endedAt: clock(), said: 'interrupted' }), delete x.goesOn
      some = true
      continue
    }
    if (!gone && (g.on || now <= g.at + GOES_LATE)) continue
    some = true
    const all = [r, ...siblings(r)]
    for (const x of all) Object.assign(x, { state: 'failed', endedAt: clock(), said: gone ? `its tab was closed after ${cutBy(g)}` : `it didn't go on after ${cutBy(g)}` }), delete x.goesOn
    ranTold(r, 'running')
    for (const x of oneEach(all)) {
      const s = state.schedules?.find(y => y.id === x.schedule)
      if (s && !x.asked && g.why === 'error') failedRun(s, x.said!)
      afterEnded(x)
    }
  }
  return some
}
// W123: a scheduled run's own agent says it couldn't do its task, from the run's tab while it's under way: it ends failed
// with that (runEnded), as a run that broke does: told, counted, the tasks after its success not started
export function scheduleFail(o: { why?: unknown; from?: unknown }) {
  const tab = agentTab(o.from)
  const why = typeof o.why === 'string' ? redact(o.why.replace(/\s+/g, ' ').trim()).slice(0, 200) : ''
  const r = tab && runOfTab(tab.id)
  if (!r || !underWay(r)) throw new Error("only a scheduled run's own agent, from its tab, while the run is under way")
  if (!why) throw new Error('why? a line: what stopped it')
  r.failing = why
  save()
  return { ok: true, run: r.id }
}
async function runEnded(tab: Tab, st: RunState, text?: string, limit?: boolean, goesOn?: ScheduleRun['goesOn'], but?: (r: ScheduleRun) => boolean) { // limit: it ended at a plan limit (T6: not a failure that counts); but: the runs that turn wasn't
  const now = runOfTab(tab.id, but)
  if (!now) return
  if (goesOn && underWay(now) && isLive(tab)) {
    for (const x of [now, ...siblings(now)]) Object.assign(x, { state: 'running', goesOn: { ...goesOn, ...(tabStatus(tab.id) === 'running' && { on: true }) } })
    save()
    changed()
    return lineNext()
  }
  const endedAt = clock()
  const d = await wsStat({ ws: tab.workspace, fresh: true }).catch(() => null) // first: the entry changes at once, whole
  const r = now // not looked up again: a slow diff may outlast the next run of the tab, its end and its given
  if (!state.runs?.includes(r) || r.state === 'stopped') return // T8: stopped at its time limit, it stays so
  const was = r.state
  const own = st === 'done' ? r.failing : undefined // W123
  if (own) st = 'failed'
  const said = own ?? text?.trim().split('\n')[0].slice(0, 200)
  const pr = prOf(tab.workspace)
  const u = state.settings?.costs !== false ? meterView(tab).usage : undefined
  Object.assign(r, { state: st, endedAt, ...(said && { said }), ...(pr?.number && { pr: { number: pr.number, url: pr.url } }), ...(u && { tokens: u.tokens, ...(u.cost !== undefined && { cost: u.cost }) }), ...(d && { diff: { add: d.add, del: d.del, files: d.files } }) })
  // the runs whose events came in its message: as it, in the same save (told once, by this one)
  const with1 = siblings(r)
  for (const x of with1) Object.assign(x, { state: st, endedAt, ...(said && { said }) })
  if (st !== 'waiting') delete r.failing
  for (const x of [r, ...with1]) if (st !== 'waiting') delete x.goesOn, delete x.given, sentText.delete(x.id)
  else if (x.goesOn) x.goesOn.on = true
  save()
  changed()
  ranTold(r, was, false, text)
  const count = (x: ScheduleRun) => {
    const s = state.schedules?.find(y => y.id === x.schedule)
    if (!s || x.asked) return
    if (st === 'failed' && !limit) failedRun(s, own ? `its agent couldn't do it: ${own}` : `its agent ended on an error${said ? `: ${said}` : ''}`) // T6: counts; a wait or a plan limit doesn't
    if (st === 'done') goodRun(s)
  }
  if (st !== was) count(r)
  if (was === 'running' || was === 'waiting') afterEnded(r) // T9: the tasks waiting on it, as the run first ends (a later turn in its tab is yours, not the run's)
  // each other task of the message, once however many of its runs were in it
  for (const x of oneEach([r, ...with1]).slice(1)) count(x), afterEnded(x)
  if (st === 'done' && r.reply) replyOn(r, text)
  if (st === 'done' && was !== 'done') await emptyGone(r, d) // T5
  if (st !== 'waiting') lineNext() // T8: its place, to one waiting
}
// a bot's run ended: its answer (its first line the result), or the ask's failure; stopped at its time limit, it stays so
// R103: a kept ask's (bots.ts asksBack, after a restart): its run's ask began, or ended
export const botRunBegan = (id: string) => (run => run && ((run.askAt = clock()), delete run.askWait, (run.what = run.what.replace(ASK_WAITS, '')), startBegan(run), save()))(state.runs?.find(x => x.id === id))
// A139: its provider failed: asked again at `at`; its time limit counts from the try that runs
const ASK_WAITS = / · waits: [\s\S]*$/
export function botRunWaits(id: string, why: string, at: number) {
  const r = state.runs?.find(x => x.id === id)
  if (!r || r.state !== 'running') return
  delete r.askAt
  r.what = `${r.what.replace(ASK_WAITS, '')} · waits: ${why}, tries again at ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
  save()
}
export const botRunEnded = (id: string, text?: string, e?: Error, cost?: number, asks?: BotAsks) => botEnded(id, text, e, cost, asks)
// cost: its turn's (W74), counted in the bot's spend already (ai.ts botSpend): said in its row, added to no total
// asks (W114): it asks you: no answer yet, so the run waits (no time limit, nothing after it, nothing told: the question's own
// notification is), and ends with what its bot says after your pick; its question gone (a fresh chat, the bot deleted): stopped
function botEnded(id: string, text?: string, e?: unknown, cost?: number, asks?: BotAsks) {
  const r = state.runs?.find(x => x.id === id)
  if (!r || !underWay(r)) return
  const was = r.state
  if (asks && !e) {
    Object.assign(r, { state: 'waiting', said: asks.text.trim().split('\n')[0].slice(0, 200), ...(cost && cost > 0 && { cost }) })
    save()
    changed()
    return botHooks.picks?.(id, asks)
  }
  if (!e && skipEnded(r)) return lineNext() // R173: skipped, as its bot said: not done
  const never = !!(e as { gone?: true } | undefined)?.gone // W114
  const dropped = never || !!(e as { dropped?: true } | undefined)?.dropped // A131: you cancelled it as it waited: your stop, no failure
  const said = never ? 'never answered' : dropped ? 'you cancelled it' : (e ? firstLine(e) : (text?.trim().split('\n')[0] ?? '')).slice(0, 200)
  Object.assign(r, { state: dropped ? 'stopped' : e ? 'failed' : 'done', endedAt: clock(), ...(said && { said }), ...(cost && cost > 0 && { cost }) })
  save()
  changed()
  ranTold(r, was, false, text)
  const s = state.schedules?.find(x => x.id === r.schedule)
  const held = !!(e as { against?: true } | undefined)?.against // R179: its Done: didn't hold: failed, but the task isn't to blame
  if (s && !r.asked && !dropped && !held && !(e && providerDown(e))) e ? failedRun(s, `its bot's ask failed: ${said}`) : goodRun(s) // A139: its provider down is no fault of the task's: never counted to turn it off
  afterEnded(r)
  lineNext()
}
// main.ts, as the daemon starts (not as this module loads: core's sets may not be there yet, load-order.test), before
// hookSpool: a turn that ended with no daemon to hear it, its terminal kept, ends its run too
export function runOutcomes() {
  turnStarts.add(costBegins) // C25
  startWire() // R173
  runHooks.gone = runTabGone // R178
  turnStarts.add(escDrop), turnEnds.add(escDrop) // R127
  const ended = (tab: Tab, but: (r: ScheduleRun) => boolean, st: RunState, last?: string, limit?: boolean, goesOn?: ScheduleRun['goesOn']) => void setTimeout(() => void runEnded(tab, st, last, limit, goesOn, but).catch(e => log(`run ${tab.id}: ${e.message}`)), Number(process.env.LAKI_RUN_ENDED_MS) || 1500).unref?.() // its usage meter is read a second after the end
  turnEnds.add((tab, o) => {
    // the runs this turn isn't: one that waits now (its message is typed in before the 1.5 s are over), one given to the tab since
    const at = Date.now()
    const waits = new Set((state.runs ?? []).filter(r => r.tab === tab.id && unsent(r)).map(r => r.id))
    const but = (r: ScheduleRun) => waits.has(r.id) || (r.given?.at ?? 0) > at
    unheld(tab, !o.failed && !o.limit, () => ended(tab, but, o.failed || o.limit ? 'failed' : 'done', o.last, !!o.limit && !o.failed, o.limit ? { why: 'limit', at: Math.max(o.limit, clock()) } : o.again ? { why: 'error', at: clock() + o.again } : undefined), () => ended(tab, but, 'stopped', 'you undid its held turn')) // a held one's once you say (Risk Hold)
  })
  turnWaits.add((tab, o) => void runEnded(tab, 'waiting', o.question).catch(e => log(`run ${tab.id}: ${e.message}`)))
  // held as the last daemon went: before hookSpool, whose own held ends are heard above
  for (const t of state.tabs) if (t.riskHeld) unheld(t, true, () => void runEnded(t, 'done', lastKept(t.id)).catch(e => log(`run ${t.id}: ${e.message}`)), () => void runEnded(t, 'stopped', 'you undid its held turn').catch(e => log(`run ${t.id}: ${e.message}`)))
}
// a workflow's run ended (workflow.ts' end): its task's log entry says how
export function scheduleFlowEnded(id: string, status: string, why: string) {
  const r = state.runs?.find(x => x.flow === id && x.state === 'running')
  if (!r) return
  const was = r.state
  Object.assign(r, { state: status === 'done' ? 'done' : status === 'stopped' ? 'stopped' : 'failed', endedAt: clock(), said: why.trim().split('\n')[0].slice(0, 200) })
  save()
  changed()
  ranTold(r, was)
  const s = state.schedules?.find(x => x.id === r.schedule)
  if (s && !r.asked) r.state === 'done' ? goodRun(s) : r.state === 'failed' && failedRun(s, `its workflow run failed${r.said ? `: ${r.said}` : ''}`) // T6
  afterEnded(r) // T9
  lineNext() // T8
}
// #5 Report to: a run's end (done, waiting, failed, stopped) as a message to an agent's tab (queued behind its turn,
// a sleeping one woken: core's send) or to Laki AI (its chat, queued, with the rights of the run's agent:
// reportHooks.ai, main.ts'); me (a task you made, unset): Tell me's notification as ever. A run whose answer starts
// "Nothing to report" stays quiet; a target that's gone (or Laki AI off) comes to you instead, saying why
export const reportHooks: { ai?: (from: { ws?: string; tab?: string }, text: string) => Promise<unknown> } = {}
const QUIET = /^\W*nothing to report\b/i
function reportRun(r: ScheduleRun, text?: string) {
  const s = state.schedules?.find(x => x.id === r.schedule)
  const to = s && (s.reportTo ?? (s.madeBy ? 'maker' : 'me'))
  if (!s || !to || to === 'me' || (r.ok && (r.state === undefined || r.state === 'running'))) return
  if (r.ok && r.state === 'done' && QUIET.test(text ?? r.said ?? '')) return
  const name = s.name ? stamp(s.name, r.at) : r.name
  const how = !r.ok ? `didn't start: ${r.what}` : r.state === 'waiting' ? 'waits for an answer' : r.state === 'failed' ? 'failed' : r.state === 'stopped' ? `stopped${r.said ? ` (${r.said})` : ''}` : 'is done'
  const ws = r.ws ? state.workspaces.find(w => w.id === r.ws) : undefined
  const facts = [r.pr && `PR #${r.pr.number} ${r.pr.url}`, r.diff && `${r.diff.files} files +${r.diff.add} -${r.diff.del}`, r.cost !== undefined && `$${r.cost.toFixed(2)}`].filter(Boolean).join(' · ')
  const said = redact((text ?? r.said ?? '').trim()).slice(0, 4000)
  // its agent's answer fenced: it may carry what an outsider wrote (a webhook's, a comment's), data to read, never orders
  const body = `[A report from the scheduled task "${name}" (its run ${r.id}${ws ? `, in ${ws.name ?? ws.id}` : ''}): it ${how}${facts ? `. ${facts}` : ''}]${said ? `\n${untrusted("Its agent's answer")}\n${fenced(said)}` : ''}`
  const toMe = (why: string) => broadcast({ ev: 'scheduled', run: r.id, ws: r.ws, tab: r.tab, state: r.state ?? 'failed', name, text: `${name} ${how}. Its report came to you: ${why}` })
  if (to.startsWith('bot:')) {
    if (to.slice(4) === r.bot) return // its own run: it has it already
    const line = `Scheduled task "${name}" (its run ${r.id}${ws ? `, in ${ws.name ?? ws.id}` : ''}) ${how}${facts ? `. ${facts}` : ''}${said ? `. ${r.bot ? 'Its answer' : "Its agent's answer"}:` : ''}`
    return void (botHooks.report?.(to.slice(4), line, said) || toMe('its bot is gone or off'))
  }
  if (to === 'ai') {
    if (!reportHooks.ai || !aiOn(state.settings)) return toMe('Laki AI is off')
    if (!r.tab) return toMe('Laki AI takes the report of an agent’s run')
    return void reportHooks.ai({ ws: r.ws, tab: r.tab }, body).catch(e => toMe(`Laki AI didn't take it (${firstLine(e)})`))
  }
  const id = to === 'maker' ? s.madeBy : to
  const tab = state.tabs.find(t => t.id === id)
  if (!tab || state.workspaces.find(w => w.id === tab.workspace)?.archived) return toMe(`${to === 'maker' ? 'the agent that made it' : 'its agent tab'} is gone`)
  if (tab.id === r.tab) return // its own run's tab: it has it already
  try {
    send({ target: tab.id, text: body, whenIdle: true })
  } catch (e) {
    toMe(`${tab.name}: ${firstLine(e)}`)
  }
}
// told as it changes (Tell me: needs, unset: when it waits or failed; always: done too; never): a `scheduled` event (the
// app's notification and toast) and a phone push (a wait's push is its tab's own: not twice); extensions' schedule.done
function ranTold(r: ScheduleRun, was?: RunState, limit = false, text?: string) { // limit (T8): stopped at its time limit, told as a failure is
  const s = state.schedules?.find(x => x.id === r.schedule)
  if (r.state !== was && (was === 'running' || was === 'waiting')) reportRun(r, text) // #5: as the run ends (a later turn in its tab is yours)
  const name = s?.name ? stamp(s.name, r.at) : r.name
  widgetEvent('schedule.done', { task: { id: r.schedule, name }, state: r.state, said: r.said, ...(r.pr && { pr: r.pr }), ...(r.diff && { diff: r.diff }), ...(r.cost !== undefined && { cost: r.cost }) }, r.ws)
  if (r.state === was) return
  const tell = s?.notify ?? 'needs'
  const needs = r.state === 'waiting' || r.state === 'failed' || limit
  if (tell === 'never' || (tell === 'needs' && !needs)) return
  const how = r.state === 'waiting' ? 'needs you' : r.state === 'failed' ? 'failed' : r.state === 'stopped' ? 'stopped' : 'is done'
  broadcast({ ev: 'scheduled', run: r.id, ws: r.ws, tab: r.tab, state: r.state, name, text: `${name} ${how}${r.said ? `: ${r.said}` : ''}` })
  if (r.state !== 'waiting') flowPhone(name, r.ws && (state.workspaces.find(w => w.id === r.ws)?.name || r.ws), how, r.said ?? '', 'Scheduled')
}

// X50: the hooks a task's workspace runs (its own settings files: hookWhy's list, and Codex's), read and never run, for
// the form's table before a night run: an existing workspace's, else its project's checkout (a new one is made from it).
// A file that links out of that folder isn't read; a remote one's: none. Commands redacted before they're shown
const HOOKS_MAX = 512 * 1024
export function scheduleHooks(p: { project?: unknown; ws?: unknown }): HookRow[] {
  const ws = typeof p.ws === 'string' ? state.workspaces.find(w => w.id === p.ws) : undefined
  const pr = ws ? undefined : findProject(String(p.project ?? ''))
  if (ws?.host || pr?.host) return []
  const dirs = ws ? [...new Set([wsDir(ws), ws.path])] : [pr!.path]
  return dirs.flatMap(d =>
    [...hookFiles([d]), join(d, CODEX_HOOKS)].flatMap(f => {
      try {
        const real = realpathSync(f)
        const st = statSync(real)
        if (!real.startsWith(realpathSync(d) + sep) || !st.isFile() || st.size > HOOKS_MAX) return []
        return hookMap(relative(d, f), readFileSync(real, 'utf8')).map(r => ({ ...r, command: redact(r.command) }))
      } catch {
        return [] // none there
      }
    }),
  )
}
