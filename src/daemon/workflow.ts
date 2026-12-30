// Workflows (on unless Settings › General › Pages turns them off: flowsOn): the engine. A run walks its workflow's graph
// (shared/workflow.ts), pinned to the version it started with, in a worktree of its own (a sidebar row, its `flow`) or
// the project's folder. Agents think inside their blocks; everything between them is decided here, and each decision
// (the block, the exit, why) goes in the run with its variables and a log. Runs live in state.flows (state.json), so a
// restart resumes each at its block. Turn ends come from core's hooks (turnEnds), PR checks from its scans (prOf).
// ponytail: runs only while the daemon is up (the Mac awake); a run block's command runs where its workspace is (an SSH
// host's on that host: onHost)
import { type ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { held, js } from './flowJs.ts'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { VERSION } from '../shared/version.ts'
import { fileURLToPath } from 'node:url'
import { tabAgent } from '../shared/install.ts'
import { agentVars, eventOk, findAction, flowsOn, isAgent, WAKE_MAX, type GateHeld, mergeActions, type RunAction, taskTitle, type Project, type Tab, type Workspace } from '../shared/types.ts'
import { bothClocks, stamp, zoneOf } from '../shared/when.ts'
import { valuesMasked } from '../shared/secrets.ts'
import { redact, redactDeep } from './share.ts'
import { eventsKeep, FIXTURE_MAX, FLOW_HEARD, heard, heardNow, lastEvents } from './flowHeard.ts'
import { sampleOf } from './flowSamples.ts'
import { acted, flowWait, flowWaits } from './flowWaits.ts'
import { repoRead, repoWrite } from './projectMemory.ts'
import { askForm } from '../shared/askForm.ts'
import { jsonFields, schemaAgain, schemaFields } from '../shared/jsonSchema.ts'
import { tabConsult } from './consult.ts'
import { agentAnswer, ANSWER_MAX, clip, LOG_DETAIL, noFields, typedSend, unmatched } from './flowSchema.ts'
import { popupShow } from './alerts.ts'
import { CALL_TIMEOUT, decideSend, type Got, hookSend, llmSend, type Send, why } from './flowSend.ts'
import { subjectFrom, subjectOf } from '../shared/flowSubject.ts'
import { SCHEMA_KINDS, answerAsk, carryFromRun, filesOf, jsonOf, nextAsk, quickWait, simWay, eventVars, FIXTURE_DIR, fixtureVars, simPath, type Branch, simTrace, queueOrder, settingsOnly, varsPeek, type Span, SPANS_MAX, EACH_CAP, EACH_MAX, itemsOf, itemVars, ACTIONS, AGENT_TIMEOUT, leftWords, pauseText, waitEnd, budgetOf, budgetText, CALL_DEPTH, type Calls, filesFinder, dollars, minutes, type Budget, bypassIn, permOf, permWords, varsFill, fillData, outsideVar, BAD_EXITS, NUM_TESTS, SHOWN_MAX, blockName, branchLabel, branchOf, check, exitsOf, fill, FLOW_ENDED, ID, inputVals, OUTWARD, outAsk, outsOf, parse, RETRY_KINDS, runOf, QUEUE_MAX, PAUSE_AFTER, STATS_RECENT, statsView, RUNS_AT_ONCE, shellFill, TURNS, type Block, type FlowHeard, type FlowRun, type FlowStatus, type FlowWait, type Workflow, type WorkflowItem, type WorkflowSource, flowPortable, flowSummary, portableFill, portableInputs } from '../shared/workflow.ts'
import { capOver, dayOver } from './cap.ts'; import { netHolds } from './offline.ts'; import { BUSY, busyPhase } from '../shared/screens.ts'
import { awake, napAdd, napsGet, napsSet, napTick, wokeAt } from './flowSleep.ts'; import { DAY_WAITS, dayClock, dayHolds, dayKid, dayStill } from './flowDay.ts'
import { addTab, clients, rtOf, answer as coreAnswer, broadcast, changed, findProject, findWs, modelCheck, modelKnown, presets, prOf, projectConfig, runDev, save, send as coreSend, sessions, settingUp, state, storageOf, tabStatus, turnEnds, turnWaits, within, unsavedWhy, wsArchive, wsNew, proofIn } from './core.ts'
import { stopTurn } from './stopWhy.ts'
import { ship } from './ship.ts'
import { dir, flowTrustDrop, flowTrustFile } from './dir.ts'
import { flowFiles, flowHooks, scheduleFlowEnded } from './schedule.ts'
import { ciLogs, prAct, scanPRs } from './pr.ts'
import { isLive } from './resources.ts'
import { cmdAlive, cmdBegan, cmdEnd, cmdOver, cmdsKeep, CUT_DONE, cutLook, kill, PGID_LINE, spawnIn } from './flowCmd.ts'
import { linkAdd } from './artifacts.ts'
import { flowAsk, flowBreakPush, flowPhone, hidden as wsHidden, mutedWs, riskGate, unheld } from './phone.ts'
import { workEnds } from './botSteps.ts'
import { againstSaid } from '../shared/botDone.ts'
import { botChat, botMade, botMay, botPicked, botReport, botRun, botsPaused, botThreadOf } from './bots.ts'
import { eventHooks, eventWs, HOPS_MAX, widgetEvent, widgetUse } from './widgets.ts'
import { abortAfter, copyTree, move, readJson, SHARED, writeAtomic } from '../shared/conn.ts'
import { budgetNow, chatSpent, costNow, parTabs, turnCost, turnFrom } from './flowCost.ts'
import { safeOn, safeSeen } from './safe.ts'
import { hostUp, live as hostLive } from './hosts.ts'

const MAX_FILE = 256 << 10
const FLOWS_KEPT = 100 // ended runs kept (live ones always)
const RUN_TIMEOUT = 10 // a run block's minutes, unless it says

const WAIT_TIMEOUT = 60 // a wait block's
const BREAKS_MAX = 100 // a run's breakpoints
// flowStart's breakpoints and step (the canvas's dots, the user's; never an agent's start): block ids; step: parked first
const breaksOf = (o: { breakpoints?: unknown; step?: unknown }) => ({
  ...(Array.isArray(o.breakpoints) && o.breakpoints.length && { breakpoints: [...new Set(o.breakpoints.filter((x): x is string => typeof x === 'string' && x.length <= 200))].slice(0, BREAKS_MAX) }),
  ...(o.step === true && { stepMode: true }),
})
const OUTPUT_LINES = 80 // a command's last lines kept
const LOG_LINES = 1000 // a run's log entries kept
const LOG_BYTES = 256 << 10 // a run's log, details and all (state.json keeps it): past it, the oldest details go
const DETAILED = 10 // the newest ended runs keep their details; older ones keep only their lines
const MIN_MS = Number(process.env.LAKI_FLOW_MIN_MS) || 60000 // a run or parallel block's timeout's minute (tests' shorter)
const RESUME_AFTER = Number(process.env.LAKI_FLOW_RESUME_MS) || 8000 // after a restart: the agents' tabs come back first (tests' shorter)
const AFTER_TURN = 900 // a turn's end to the next block: core types what was queued at 800 ms
const RETRY_WAIT = [10, 60] // seconds before a block's first try again, then before each later one
const COMPACTING = /\bcompacting\b|compacting (the )?conversation|summari[sz]ing (the )?(conversation|chat)/i
const STALL = 10 * 60000 // an agent block's tab printing nothing this long while it works: a nudge, then you
const NUDGE = `Laki here: nothing printed for ${STALL / 60000} minutes. Finish this step, or say what is blocking you.`
const RESUMED = 'Laki restarted while you were on this step. Finish it, then stop.' // the agent's chat came back with the prompt in it
const STALLED = ['Nudge again', 'Try again', 'Skip it', 'Stop the run'] // a stalled agent's stuck: Stop the run last (flowAnswer's)

export const on = () => {
  if (!flowsOn(state.settings)) throw new Error('Workflows are off: turn them on in Settings › General › Pages')
}

// ---------- workflows: yours (<data>/workflows), a project's (.laki/workflows in its folder), and the templates that
// come with Laki (the repo's workflows/, next to out/ when built: read only, never run, Use this… copies one)

const yoursDir = () => join(dir, 'workflows')
const here = dirname(fileURLToPath(import.meta.url))
const BUILTIN = [join(here, '../../workflows'), join(here, '../workflows')].find(d => existsSync(d))
const template = (name: string) => new Error(`${name} is a template: Use this… in Workflows copies it, then run or change the copy`)
const projectDir = (p: Project) => join(p.path, '.laki', 'workflows')
const usable = (p: Project) => !p.kind && !p.host // a project's own workflows: not an SSH host's repo (its files are there; its workspaces run yours: picked)

function item(text: string, id: string, source: WorkflowSource, project?: string, path?: string): WorkflowItem {
  const { workflow, problems } = parse(text, id)
  const was = source === 'project' ? state.flowTrust?.[agentKey(source, id, project)] : undefined
  const untrusted = source === 'project' && was !== textHash(text)
  const k = agentKey(source, id, project)
  const stats = statsView(state.flowStats?.[k])
  const events = lastEvents.get(k)
  return { ...workflow, source, project, path, text, problems: [...problems, ...check(workflow, { find: callFinder(source, project), untrusted })], ...(stats && { stats }), ...(events?.length && { events }), ...(byAgent(k) && { byAgent: true }), ...(untrusted && { untrusted: true, ...(was && { changed: true }), ...(skipped.get(k) && { skipped: skipped.get(k) }) }) }
}
// a project's workflow (.laki/workflows: the repo's, git may bring it) is trusted by its text's hash once you save it in
// the editor or trust it in its sheet (flowTrust); one that isn't (new from git, changed since) never starts on an
// event, a schedule or an agent's ask; the app's Start runs it, you're looking at it there
const textHash = (t: string) => createHash('sha256').update(t).digest('hex')
// a call block's workflow: in the caller's own folder (yours run yours, a project's its project's), by id or name, its
// trust as item() has it
function callFinder(source: WorkflowSource, project?: string): Calls['find'] {
  const p = source === 'project' ? state.projects.find(x => x.id === project) : undefined
  const d = source === 'yours' ? yoursDir() : p && usable(p) ? projectDir(p) : undefined
  const read = (id: string) => {
    try {
      const path = join(d!, `${id}.md`)
      return statSync(path).size > MAX_FILE ? undefined : readFileSync(path, 'utf8')
    } catch {
      return undefined
    }
  }
  const ids = () => {
    try {
      return readdirSync(d!).filter(x => x.endsWith('.md') && ID.test(x.slice(0, -3))).sort().map(x => x.slice(0, -3))
    } catch {
      return []
    }
  }
  return d ? filesFinder(ids, read, (id, text) => source === 'project' && state.flowTrust?.[agentKey(source, id, project)] !== textHash(text)) : () => undefined
}
// a run's call blocks' workflows (FlowRun's inner and calls), as the files are now: each one's blocks copied in as
// <call>/<id> (nested: <call>/<call>/<id>), their ways, children and sessions renamed with them, an agent's mode its
// head's when it has none. check has refused a missing one, a loop and past CALL_DEPTH
function inlined(wf: WorkflowItem) {
  const find = callFinder(wf.source, wf.project)
  const inner: Block[] = []
  const calls: NonNullable<FlowRun['calls']> = {}
  const walk = (blocks: Block[], pre: string, depth: number) => {
    for (const b of blocks.flatMap(x => (x.kind === 'each' ? (x.children ?? []) : [x])).filter(x => x.kind === 'call')) { // W20: one in a for-each's body too
      const c = depth < CALL_DEPTH ? find(b.workflow?.trim() ?? '')?.workflow : undefined
      if (!c) continue
      const call = `${pre}${b.id}`
      const ren = (id: string) => `${call}/${id}`
      const start = c.blocks.find(x => x.kind === 'start')
      calls[call] = { id: c.id, name: c.name, ...(c.vars && { vars: c.vars }), ...(start?.inputs && { inputs: start.inputs }) }
      for (const x of c.blocks) {
        const y: Block = { ...JSON.parse(JSON.stringify(x)), id: ren(x.id), name: `${blockName(b)} › ${blockName(x)}` }
        delete y.at
        for (const k of Object.keys(y.to ?? {})) y.to![k] = ren(y.to![k])
        for (const o of y.options ?? []) if (o.to) o.to = ren(o.to)
        if (y.max?.to) y.max.to = ren(y.max.to)
        if (y.session && !['run', 'new'].includes(y.session)) y.session = ren(y.session)
        if (y.kind === 'agent' && y.perm === undefined && c.perm) y.perm = c.perm
        for (const k of y.children ?? []) Object.assign(k, { name: k.name || k.id, id: ren(k.id) })
        inner.push(y)
      }
      walk(c.blocks, `${call}/`, depth + 1)
    }
  }
  walk(wf.blocks, '', 0)
  return { inner, calls }
}
// every block a run of it may run: its own, a parallel's children, its calls' workflows' (an agent's event, bypass)
const everyBlock = (wf: WorkflowItem) => [...wf.blocks, ...inlined(wf).inner].flatMap(b => [b, ...(b.children ?? [])])
function trust(source: WorkflowSource, id: string, project: string | undefined, text: string) {
  if (source !== 'project') return
  const k = agentKey(source, id, project)
  state.flowTrust = { ...state.flowTrust, [k]: textHash(text) }
  writeAtomic(flowTrustFile(k), text, 0o600) // what you allowed, for the next change's diff (flowTrustDiff)
  skipped.delete(k)
  told.delete(k)
}
// an untrusted one an event or a schedule would have started: counted (skipped, the index's row), and told once per
// workflow and file version (told: the text's hash): a notification and a toast, Look… opens it (never an Allow: you
// read it first). In memory: a restart forgets them. ponytail: an open index's count moves on the first skip and as
// the page opens, not at each one
const skipped = new Map<string, number>()
const told = new Map<string, string>()
function refused(wf: WorkflowItem, on: string) {
  const k = agentKey(wf.source, wf.id, wf.project)
  skipped.set(k, (skipped.get(k) ?? 0) + 1)
  if (told.get(k) === textHash(wf.text)) return
  told.set(k, textHash(wf.text))
  broadcast({ ev: 'flow', kind: 'refused', name: wf.name, wf: { id: wf.id, source: wf.source, project: wf.project }, on, changed: !!wf.changed })
  flowFiles.heard = Date.now()
  changed()
}
export function flowTrust(o: Ref & { text: string }) {
  on()
  const wf = flowFind({ ...o, source: 'project' })
  if (wf.text !== o.text) throw new Error(`${wf.name} changed since you looked at it: look again`)
  trust('project', wf.id, wf.project, wf.text)
  save()
  flowFiles.at = Date.now()
  changed()
  return { ...wf, untrusted: undefined }
}
// the trust sheet's diff: the text you allowed (was: none for one never allowed, or allowed before its text was kept)
// and the file as it is now. The user's (gates.ts: an agent would read it to shape its change); no model asked
export function flowTrustDiff(o: Ref) {
  on()
  const wf = flowFind({ ...o, source: 'project' })
  const k = agentKey('project', wf.id, wf.project)
  let was: string | undefined
  try {
    was = readFileSync(flowTrustFile(k), 'utf8')
  } catch {}
  return { ...(was !== undefined && textHash(was) === state.flowTrust?.[k] && { was }), now: wf.text } // a file that isn't the hash's: not what you allowed
}

function readDir(d: string, source: WorkflowSource, project?: string): WorkflowItem[] {
  let names: string[] = []
  try {
    names = readdirSync(d).filter(f => f.endsWith('.md') && ID.test(f.slice(0, -3))).sort()
  } catch {
    return []
  }
  return names.flatMap(f => {
    const path = join(d, f)
    try {
      if (statSync(path).size > MAX_FILE) return []
      return [item(readFileSync(path, 'utf8'), f.slice(0, -3), source, project, path)]
    } catch {
      return []
    }
  })
}

// workflows an agent wrote (MCP's laki_workflow_write), until the user saves them in the app: an agent can't run one
const agentKey = (source: WorkflowSource, id: string, project?: string) => `${source}:${project ?? ''}:${id}`
const byAgent = (k: string) => (state.flowsByAgent ?? []).includes(k)
function markAgent(k: string, on: boolean) {
  if (on === byAgent(k)) return
  state.flowsByAgent = on ? [...(state.flowsByAgent ?? []), k] : state.flowsByAgent!.filter(x => x !== k)
  save()
}

export function flowList(o: { project?: string } = {}): WorkflowItem[] {
  on()
  const only = o.project ? findProject(o.project).id : undefined
  return [
    ...readDir(yoursDir(), 'yours'),
    ...state.projects.filter(p => usable(p) && (!only || p.id === only)).flatMap(p => readDir(projectDir(p), 'project', p.id)),
    ...(BUILTIN ? readDir(BUILTIN, 'builtin') : []),
  ]
}

type Ref = { id: string; source?: WorkflowSource; project?: string }
// a file's folder: yours, or the project's (its id checked: never a path)
function fileOf(o: Ref) {
  if (!ID.test(String(o.id ?? ''))) throw new Error(`${o.id}? a workflow's id: letters, digits, - _`)
  if (o.source === 'builtin') throw template(o.id)
  if (o.source === 'project') {
    const p = findProject(String(o.project ?? ''))
    if (!usable(p)) throw new Error(`${p.name} can't keep workflows (Terminals, Browsers and SSH hosts can't)`)
    return { d: projectDir(p), path: join(projectDir(p), `${o.id}.md`), project: p.id }
  }
  if (o.source && o.source !== 'yours') throw new Error(`${o.source}? a workflow is yours or a project's`)
  return { d: yoursDir(), path: join(yoursDir(), `${o.id}.md`) }
}

export function flowFind(o: Ref): WorkflowItem {
  on()
  if (!o.source) {
    // no source: the project's, then yours
    const all = flowList(o.project ? { project: o.project } : {})
    const hit = all.find(w => w.id === o.id && w.source === 'project') ?? all.find(w => w.id === o.id)
    if (!hit) throw new Error(`no workflow ${o.id}`)
    return hit
  }
  if (o.source === 'builtin') {
    const hit = ID.test(String(o.id ?? '')) && BUILTIN ? readDir(BUILTIN, 'builtin').find(w => w.id === o.id) : undefined
    if (!hit) throw new Error(`no template ${o.id}`)
    return hit
  }
  const f = fileOf(o)
  if (!existsSync(f.path)) throw new Error(`no workflow ${o.id}`)
  return item(readFileSync(f.path, 'utf8'), o.id, o.source, f.project, f.path)
}

// saved as it is, problems and all (the page shows them; a run refuses them); what was there goes to its history first
// by: 'agent' (MCP's, an agent tab's: main.ts), marked until you save it; 'ai' (Laki AI's, aiRpc): as yours when it
// changed only the settings of one that runs (settingsOnly: one you saved, a project's trusted as it was), else an agent's
export function flowSave(o: Ref & { text: string; by?: 'agent' | 'ai' }): WorkflowItem {
  on()
  const text = String(o.text ?? '')
  if (Buffer.byteLength(text) > MAX_FILE) throw new Error('a workflow file is 256 KB at most')
  const source = o.source ?? 'yours'
  const f = fileOf({ ...o, source })
  const k = agentKey(source, o.id, f.project)
  const old = o.by === 'ai' && existsSync(f.path) ? readFileSync(f.path, 'utf8') : undefined
  const agent = o.by === 'agent' || (o.by === 'ai' && !(old !== undefined && !byAgent(k) && (source !== 'project' || state.flowTrust?.[k] === textHash(old)) && settingsOnly(old, text)))
  mkdirSync(f.d, { recursive: true })
  keepOld(histOf({ ...o, project: f.project }), f.path, text)
  writeAtomic(f.path, text, SHARED) // R7: whole or not at all; the user's file (a project's is in its repo)
  markAgent(k, agent)
  if (!agent) trust(source, o.id, f.project, text) // saved in the editor: you've read it; Laki AI's settings only: as it was
  flowFiles.at = Date.now()
  changed()
  return item(readFileSync(f.path, 'utf8'), o.id, o.source ?? 'yours', f.project, f.path)
}

// to the trash, a project's too (git may not have it yet): Undo is flowRestore
export function flowRm(o: Ref & { by?: 'agent' }) {
  on()
  const f = fileOf(o)
  if (!existsSync(f.path)) throw new Error(`no workflow ${o.id}`)
  const at = Date.now()
  const t = join(trashDir(), `${o.id}-${at}`)
  mkdirSync(t, { recursive: true })
  const name = parse(readFileSync(f.path, 'utf8'), o.id).workflow.name
  move(f.path, join(t, 'workflow.md'))
  const k = agentKey(o.source ?? 'yours', o.id, f.project)
  writeFileSync(join(t, 'trash.json'), JSON.stringify({ id: o.id, source: o.source ?? 'yours', project: f.project, name, path: f.path, at, ...((byAgent(k) || o.by === 'agent') && { byAgent: true }) } satisfies Trashed))
  markAgent(k, false)
  if (state.flowStats?.[k]) delete state.flowStats[k], save() // its runs' tally goes with it (a restore starts over)
  if (state.flowTrust?.[k]) flowTrustDrop([k], state.flowTrust), save() // a project's: its trust too (restored, it's asked again)
  if (lastEvents.delete(k)) eventsKeep()
  skipped.delete(k), told.delete(k)
  flowFiles.at = Date.now()
  changed()
  return { ok: true, trash: basename(t) }
}

// ---------- the trash: <data>/workflow-trash/<id>-<ms>/ (workflow.md; trash.json says what and from where), kept
// TRASH_DAYS, the newest TRASH_MAX. History: each save keeps the file as it was, <data>/workflow-history/<yours-<id> or
// project-<project>-<id>>/<ms>.md, the last HISTORY
type Trashed = { id: string; source: WorkflowSource; project?: string; name: string; path: string; at: number; byAgent?: boolean }
const TRASH_DAYS = 30
const TRASH_MAX = 20
const HISTORY = 20
const trashDir = () => join(dir, 'workflow-trash')
const histOf = (o: Ref) => join(dir, 'workflow-history', o.source === 'project' ? `project-${o.project}-${o.id}` : `yours-${o.id}`)
export function flowTrash() {
  on()
  let names: string[] = []
  try {
    names = readdirSync(trashDir())
  } catch {}
  return names.flatMap(n => (m => (m ? [{ trash: n, ...m }] : []))(readJson<Trashed>(join(trashDir(), n, 'trash.json')))).sort((a, b) => b.at - a.at)
}
// Undo: back where it was; refused when a workflow of that id is there now
export function flowRestore(o: { trash: string; by?: 'agent' }) {
  on()
  const n = String(o.trash ?? '')
  const m = /^[\w?-]{1,41}-\d+$/.test(n) ? readJson<Trashed>(join(trashDir(), n, 'trash.json')) : undefined
  if (!m) throw new Error(`no ${n} in the trash: laki flow trash lists it`)
  if (existsSync(m.path)) throw new Error(`a workflow ${m.id} is there now: not restored`)
  mkdirSync(dirname(m.path), { recursive: true })
  move(join(trashDir(), n, 'workflow.md'), m.path)
  rmSync(join(trashDir(), n), { recursive: true, force: true })
  markAgent(agentKey(m.source, m.id, m.project), !!m.byAgent || o.by === 'agent') // an agent's stays its own; what an agent brings back is its own
  flowFiles.at = Date.now()
  changed()
  return item(readFileSync(m.path, 'utf8'), m.id, m.source, m.project, m.path)
}
// at start and hourly: past TRASH_DAYS, and past the newest TRASH_MAX, gone for good
export function flowTrashTidy(now = Date.now()) {
  if (!flowsOn(state.settings)) return
  const keep = flowTrash().filter((e, i) => i < TRASH_MAX && now - e.at <= TRASH_DAYS * 86400e3)
  const kept = new Set(keep.map(e => e.trash))
  let names: string[] = []
  try {
    names = readdirSync(trashDir())
  } catch {}
  for (const n of names) {
    if (kept.has(n)) continue
    // its history too, unless a workflow of that id is back or another of it is still in the trash
    const m = readJson<Trashed>(join(trashDir(), n, 'trash.json'))
    if (m && !existsSync(m.path) && !keep.some(e => histOf(e) === histOf(m))) rmSync(histOf(m), { recursive: true, force: true })
    rmSync(join(trashDir(), n), { recursive: true, force: true }) // one without a trash.json (cut short) too
  }
}
// the file as it was before a write (not when it's the same), the newest HISTORY kept
function keepOld(h: string, path: string, text: string) {
  let was: string
  try {
    was = readFileSync(path, 'utf8')
  } catch {
    return // a new one
  }
  if (was === text) return
  mkdirSync(h, { recursive: true })
  let at = Date.now()
  while (existsSync(join(h, `${at}.md`))) at++
  writeFileSync(join(h, `${at}.md`), was)
  for (const x of versions(h).slice(HISTORY)) rmSync(join(h, `${x}.md`), { force: true })
}
const versions = (h: string) => {
  try {
    return readdirSync(h).filter(n => /^\d+\.md$/.test(n)).map(n => Number(n.slice(0, -3))).sort((a, b) => b - a)
  } catch {
    return []
  }
}
// its earlier versions, newest first (at, size, first line); with at: that one's text
export function flowHistory(o: Ref & { at?: number }) {
  on()
  const f = fileOf({ ...o, source: o.source ?? 'yours' })
  const h = histOf({ ...o, project: f.project })
  if (o.at !== undefined) {
    if (!versions(h).includes(Number(o.at))) throw new Error(`no version of ${o.id} from then`)
    return { at: Number(o.at), text: readFileSync(join(h, `${Number(o.at)}.md`), 'utf8') }
  }
  return versions(h).map(at => {
    const text = readFileSync(join(h, `${at}.md`), 'utf8')
    return { at, size: Buffer.byteLength(text), first: text.split('\n').find(l => l.trim())?.trim().slice(0, 120) ?? '' }
  })
}
// a version back: written as a save would (the one there now goes to its history first)
export function flowRevert(o: Ref & { at: number; by?: 'agent' }) {
  if (!Number.isFinite(Number(o.at))) throw new Error('which version? (at: flowHistory lists them)')
  const v = flowHistory(o) as { text: string }
  return flowSave({ id: o.id, source: o.source, project: o.project, text: v.text, by: o.by }) // an agent's: marked, never trusted
}

// ---------- runs

const runs = () => (state.flows ??= [])
const live = (r: FlowRun) => !FLOW_ENDED.includes(r.status)
// #5: what a run causes (its workspace, tabs, ship, archive): its id and one hop more than the event that started it (core's Cause)
const hop = (r: FlowRun) => (r.hops ?? 0) + 1
const cause = (r: FlowRun) => ({ run: r.id, hops: hop(r) })
const going = (r: FlowRun) => live(r) && r.status !== 'queued' && !r.sim // started (a simulation never)
// a wait that frees its at once: slot: paused, asking you (an ask, a confirm, a stuck block, a decision) or waiting for a
// time; back from it (enter), it takes a slot again, or waits for one (slot) ahead of the queued runs
const FREES: (FlowWait['kind'] | undefined)[] = ['hold', 'ask', 'confirm', 'stuck', 'decide', 'timer', 'slot']
// but not a stalled or over-budget agent's ask while its turn still runs (that agent is at work: flowTick's next frees it
// once the turn ends). ponytail: a confirm's yes acts at once, past at once for that one action
const frees = (w?: FlowWait) => FREES.includes(w?.kind) && !(w && 'tab' in w && w.tab && tabStatus(w.tab) === 'running')
const slotted = (r: FlowRun) => going(r) && !frees(r.wait) && !parAsks(r) // what at once: counts
const ofRun = (r: FlowRun) => ({ id: r.workflow, source: r.source, project: r.project })
const slotFree = (r: FlowRun) => runs().filter(x => x !== r && slotted(x) && runOf(x, ofRun(r))).length < (r.flow.runs ?? RUNS_AT_ONCE)
const freed = () => void setImmediate(next) // a run's wait freed its slot: the next one may go
const procs = new Map<string, ChildProcess>() // a run block's command, by run
const calls = new Map<string, AbortController>() // an AI call's or a webhook's request, by run
const blockOf = (r: FlowRun, id?: string) => r.flow.blocks.find(b => b.id === id) ?? r.inner?.find(b => b.id === id) ?? hostOf(r, id)?.children?.find(b => b.id === id)
// the for-each block whose body a block is in (its id: a body's are unique in the file, a call's inlined as <call>/<id>)
const hostOf = (r: FlowRun, id?: string) => (id ? [...r.flow.blocks, ...(r.inner ?? [])].find(b => b.kind === 'each' && b.children?.some(c => c.id === id)) : undefined)
const scopeOf = (id?: string) => (id?.includes('/') ? id.slice(0, id.lastIndexOf('/')) : undefined) // a called block's call block
const wsOf = (r: FlowRun) => state.workspaces.find(w => w.id === r.ws)

export function flowGet(o: { id: string }): FlowRun {
  on()
  const r = runs().find(x => x.id === o.id)
  if (!r) throw new Error(`no workflow run ${o.id}`)
  return r
}
// a simulation's trace (shared/workflow.ts simTrace), for a caller of the API; the page works it out from flowGet's run
export const flowTrace = (o: { id: string }) => simTrace(flowGet({ id: String(o?.id ?? '') }))

// a log entry: its time and line, then what went with it (a prompt, an answer, a command's output) on the lines after
function say(r: FlowRun, line: string, detail?: string) {
  const t = new Date().toTimeString().slice(0, 8)
  line = `${'  '.repeat(r.cur?.split('/').length ? r.cur.split('/').length - 1 : 0)}${scrub(r, line)}` // inside a call: indented
  const d = scrub(r, String(detail ?? '').trim())
  r.log.push(`${t} ${line}${d ? `\n${d.length > LOG_DETAIL ? `…${d.slice(-LOG_DETAIL)}` : d}` : ''}`)
  if (r.log.length > LOG_LINES) r.log.splice(0, r.log.length - LOG_LINES)
  let size = r.log.reduce((n, l) => n + l.length, 0)
  for (let i = 0; size > LOG_BYTES && i < r.log.length - 1; i++) {
    const was = r.log[i]
    r.log[i] = bare(was)
    size -= was.length - r.log[i].length
  }
}
// an entry's line without its detail
const bare = (l: string) => (l.includes('\n') ? `${l.slice(0, l.indexOf('\n'))} …` : l)
// usd: the cost of the visit it ends (leave's and retry's: the span they just closed), the run page's badge
function decide(r: FlowRun, b: Block, exit: string, why: string, you = false, usd?: number) {
  r.decisions.push({ at: Date.now(), block: b.id, exit, why, ms: Date.now() - (r.at ?? Date.now()), ...(usd && { usd }), ...(you && { you }), ...(BAD_EXITS.includes(exit) && { bad: true }) })
  if (r.decisions.length > 300) r.decisions.splice(0, r.decisions.length - 300)
}
const touch = () => (runs().forEach(trackWait), save(), changed())
// an agent block's profile, and its agent: its preset's (claude, codex, a command…), else the name as it is
const profileOf = (preset?: string) => presets().find(p => p.name === (preset || 'claude'))
const agentOf = (preset?: string) => profileOf(preset)?.agent ?? (preset || 'claude')
const bypass = (wf: Workflow) => bypassIn(wf, b => profileOf(b.agent)) // its profile's mode and flags count too

// what {{…}} fills: the run's own, the workspace's, its PR's (now)
function varsOf(r: FlowRun): Record<string, string> {
  const ws = wsOf(r)
  const pr = ws && prOf(ws.id)
  // the agent variables ({{branch}}, {{path}}…: what actions and templates take) under the run's own
  const agent = ws ? Object.fromEntries(Object.entries(agentVars(ws, { project: state.projects.find(p => p.id === ws.project)?.name, pr: pr?.url })).filter((e): e is [string, string] => e[1] !== undefined)) : {}
  // W20: in a call, not the item of the for-each it runs in: its with: gives that, fenced (here its block's unknown, so it
  // wouldn't be); an agent variable of that name ({{port}}) is itself again
  const items: string[] = []
  for (let s = scopeOf(r.cur); s; s = scopeOf(s)) (h => h && items.push(h.as || 'item'))(hostOf(r, s))
  const kept = items.length ? Object.fromEntries(Object.entries(r.vars).filter(([k]) => !items.some(as => k === as || k.startsWith(`${as}.`)))) : r.vars
  const all = { ...varsFill(r.flow.vars, state.settings?.flowVars), ...agent, ...kept, ...(ws && { 'ws.branch': ws.branch, 'ws.path': ws.path, 'ws.id': ws.id, base: ws.base }), ...(pr && { 'pr.url': pr.url, 'pr.number': String(pr.number) }) }
  // inside a call: its workflow's own variables, task and inputs, and steps.<id>.* its own blocks' (kept as <call>/<id>)
  const p = scopeOf(r.cur)
  const c = p ? r.calls?.[p] : undefined
  if (!p || !c) return all
  const own = Object.fromEntries(Object.entries(r.vars).flatMap(([k, v]) => (k.startsWith(`steps.${p}/`) ? [[`steps.${k.slice(p.length + 7)}`, v]] : [])))
  const outer = Object.fromEntries(Object.entries(all).filter(([k]) => !/^(steps|inputs|vars)\./.test(k)))
  return { ...outer, ...varsFill(c.vars, state.settings?.flowVars), task: c.task ?? '', ...c.given, ...own }
}

// W1: what an agent's or a model's prompt fills: outside variables fenced as data (fillData). The run's event: its trigger's
const dataFill = (r: FlowRun, text: string, vars: Record<string, string>) => fillData(text, vars, k => outsideVar(k, /^(?:event|try) (.+)$/.exec(r.trigger)?.[1], scopeBlocks(r)), ANSWER_MAX)
// the blocks {{steps.<id>…}} names where the run is: its own, or a call's (their ids as its workflow has them); children too
const scopeBlocks = (r: FlowRun) => {
  const p = scopeOf(r.cur)
  const all = [...r.flow.blocks, ...(r.inner ?? [])].flatMap(b => [b, ...(b.children ?? [])])
  return p ? all.filter(b => scopeOf(b.id) === p).map(b => ({ ...b, id: b.id.slice(p.length + 1) })) : all.filter(b => !b.id.includes('/'))
}

// a workspace a run is given (flowStart's ws: its id or name, the project's first): live, a project's that keeps
// workflows, no other run going or queued there (self: the run begin checks it for)
function picked(ref: string, project?: string, self?: FlowRun): Workspace {
  const named = state.workspaces.filter(w => w.name === ref && !w.archived)
  const ws = state.workspaces.find(w => w.id === ref) ?? (project ? named.find(w => w.project === findProject(project).id) : undefined) ?? named[0] ?? findWs(ref)
  const name = ws.name ?? ws.id
  const p = state.projects.find(x => x.id === ws.project)
  if (ws.archived) throw new Error(`${name} is archived: restore it first`)
  if (tidying.has(ws.id)) throw new Error(`${name} is being archived: its run is done`)
  if (!p || p.kind) throw new Error(`${name} can't run workflows (Terminals and Browsers can't)`) // an SSH host's: its run blocks there (spawnIn)
  if (project && findProject(project).id !== p.id) throw new Error(`${name} is ${p.name}'s, not ${findProject(project).name}'s`)
  const there = runs().find(x => x !== self && live(x) && (x.ws === ws.id || x.pick === ws.id))
  if (there) throw new Error(`${name} has a run going: ${there.flow.name}`)
  return ws
}

type Start = { subject?: unknown /* W120: a PR's or an issue's address, or a run's own */; tz?: string /* W17: its schedule's time zone */; check?: string /* W18: what its schedule's Check first printed: {{check_output}} */; fromBot?: string /* W9: main.ts' call sets it, a bot's only */; fromChat?: string /* A97: and the chat of its that calls */;
  workflow?: string /* none: again's or from's run says it */; source?: WorkflowSource; project?: string; ws?: string; task?: string; dry?: boolean; trigger?: string; by?: 'agent'; agent?: string; editor?: boolean; inputs?: Record<string, string>; event?: Record<string, unknown>; evWs?: string; hops?: number; again?: string; from?: { run: string; block: string }; budget?: string; tab?: string; simulate?: { from?: string; answers?: Record<string, string | string[]>; fixture?: string }; dryRun?: boolean; breakpoints?: unknown; step?: unknown } // simulate (W7): simStart's (dryRun: the same, nothing runs; dry: only outward actions said); evWs, hops: an event's (its workspace, its hops); budget: this run's ('' none), over the file's

// the tab you picked in Run: an agent tab of the run's workspace, alive (picked() refuses a workspace a live run has);
// its agent's blocks that run in the run's session (session: run) go to it, as `run:<preset>` keys. Never an agent's
// call: your chat is yours
function yourTab(wf: WorkflowItem, o: Start, t: Tab | undefined, pick?: Workspace): string[] {
  if (o.by === 'agent') throw new Error("an agent can't run a workflow in your tab: start it yourself, or leave out tab")
  if (!t || t.kind !== 'agent' || !isLive(t)) throw new Error('that tab is gone, or not an agent’s')
  if (!pick || t.workspace !== pick.id) throw new Error(`that tab is in another workspace than the run's`)
  const ag = tabAgent(t, presets())
  const mine = wf.blocks.filter(b => b.kind === 'agent' && !b.consult && (!b.session || b.session === 'run') && agentOf(b.agent) === ag)
  // a block's own permission mode (or the head's) is what it may do: a tab in another one would act otherwise. The tab's
  // now: claude's read off its screen (⇧⇥ changes it), else what it started in
  const live = rtOf(t.id).mode
  const now = (live === undefined ? (t.perm ?? profileOf(t.profile)?.perm) : live) || 'default'
  const off = mine.find(b => (p => p !== undefined && (p || 'default') !== now)(permOf(wf, b, ag!)))
  if (off) throw new Error(`${blockName(off)} runs in ${permWords(permOf(wf, off, ag!), undefined, ag!) || permOf(wf, off, ag!)} mode and ${t.name} doesn't: pick a tab in that mode, or a new one`)
  const keys = [...new Set(mine.map(b => `run:${b.agent || 'claude'}`))]
  if (!keys.length) throw new Error(`${wf.name} has no ${ag ?? 'such'} block that runs in the run's session: its agents get tabs of their own`)
  return keys
}

// Run again (again: an ended run's id): its workflow as the file is now (often the point: a fixed one), its project,
// task and inputs, dry or not, its workspace for runs in: here (still live). Run from here (from: an ended run and a
// block of the file now): a new run in its workspace (live: no new worktree), its state, entering that block
function rerun(o: Start, old: FlowRun): Start {
  if (live(old)) throw new Error('that run is still going: stop it first')
  const now = flowFind({ id: old.workflow, source: old.source, project: old.project })
  const ws = state.workspaces.find(w => w.id === old.ws)
  const inputs = Object.fromEntries((now.blocks.find(b => b.kind === 'start')?.inputs ?? []).filter(i => `inputs.${i.name}` in old.vars).map(i => [i.name, old.vars[`inputs.${i.name}`]]))
  const base = { ...o, ...(old.tz !== old.flow.tz && { tz: old.tz }) /* its schedule's */, ...(old.vars.check_output && { check: old.vars.check_output }), workflow: old.workflow, source: old.source, project: old.project, task: old.task, dry: o.dry ?? old.dry, inputs, subject: old.subject }
  if (!o.from) return { ...base, ws: o.ws ?? (now.where === 'here' && ws && !ws.archived ? ws.id : undefined), trigger: `again ${old.id}` }
  if (!ws) throw new Error('its workspace is gone: Run again instead')
  if (ws.archived) throw new Error(`its workspace ${ws.name ?? ws.id} is archived: Restore it (the sidebar's Archived), or Run again`)
  if (!now.blocks.some(b => b.id === o.from!.block)) throw new Error(`${o.from.block} isn't a block of ${now.name} now`)
  return { ...base, ws: ws.id, trigger: `from ${old.id} at ${o.from.block}` }
}

export async function flowStart(o: Start) {
  on()
  if (o.simulate || o.dryRun) return simStart({ ...o, simulate: o.simulate ?? {} })
  const old = o.again || o.from ? flowGet({ id: String(o.again ?? o.from?.run ?? '') }) : undefined
  if (old) o = rerun(o, old)
  const mine = o.tab ? tabOf(o.tab) : undefined // Run's Agent tab: a session of yours its agent's blocks go to
  if (o.tab && !mine) throw new Error('that tab is gone, or not an agent’s')
  if (o.tab && !o.ws) o = { ...o, ws: mine!.workspace }
  const pick = o.ws ? picked(o.ws, o.project) : undefined
  if (!pick && !o.project) throw new Error('which project? (or a workspace: ws)')
  if (!o.workflow) throw new Error('which workflow? (or again: a run)')
  const wf = flowFind({ id: o.workflow, source: o.source, project: pick?.project ?? o.project })
  if (wf.source === 'builtin') throw template(wf.name)
  if (wf.problems.length) throw new Error(`${wf.name} can't run: ${wf.problems[0]}`)
  // one an agent wrote: only the app's Start in its editor (editor, never an agent's) runs it until the user saves it;
  // not a schedule, an event, Run again, Run from here, the CLI or MCP
  if (wf.byAgent && (o.by === 'agent' || !o.editor)) throw new Error(`an agent wrote ${wf.name}: the user runs it first, from its editor in Laki's Workflows, or saves it there once they've read it`)
  if (wf.untrusted && o.trigger?.startsWith('schedule ')) refused(wf, 'schedule')
  const lined = inlined(wf) // its calls' workflows' blocks, as they are now
  const paused = !wf.untrusted && wf.stats?.paused // by itself only: Run, the CLI and MCP start it by hand
  if (paused && /^(schedule|event) /.test(o.trigger ?? '')) throw new Error(`paused: ${paused.why}; turn it on again in Workflows`)
  if (wf.untrusted && (o.by === 'agent' || (o.event && !o.editor) || o.trigger?.startsWith('schedule '))) throw new Error(`${wf.name} comes with the repo and isn't allowed as it is yet: open it in Laki's Workflows, read it, then Allow or Save it`)
  const proj = findProject(pick?.project ?? o.project!)
  // each agent block's model, effort, permission mode and fast mode for its preset's agent, before any workspace is made
  for (const b of [...wf.blocks, ...lined.inner].filter(x => x.kind === 'agent')) {
    const ag = agentOf(b.agent)
    if (isAgent(ag))
      try {
        modelCheck(ag, b.model, b.effort, permOf(wf, b, ag), b.fast, undefined, b.subagents)
        await modelKnown(ag, b.model || profileOf(b.agent)?.model?.trim(), pick ?? { path: proj.path, project: proj.id, host: proj.host }, b.agent) // opencode's: one it doesn't know would start on its last used model
      } catch (e) {
        throw new Error(`${wf.name} can't run: ${blockName(b)}: ${(e as Error).message}`)
      }
  }
  const yours = o.tab ? yourTab(wf, o, mine, pick) : []
  const never = bypass({ ...wf, blocks: [...wf.blocks, ...lined.inner] }).map(blockName)
  if (o.by === 'agent' && never.length) throw new Error(`${wf.name} runs an agent that never asks (bypass permissions: ${never.join(', ')}): start it yourself`)
  if (proj.kind) throw new Error('workflows run in a project: Terminals and Browsers have none')
  if (wf.where === 'here' && !pick) throw new Error(`${wf.name} runs in a workspace you have: pick one (its ⋯ › Run workflow, or --ws)`)
  if (wf.where === 'worktree' && !pick && proj.git === false) throw new Error(`${proj.name} isn't a git repository: ${wf.name} runs in a worktree (runs in: main works there)`)
  const on1 = pick ?? state.workspaces.find(w => w.id === o.evWs) // W120
  const given = o.subject as { url?: unknown; title?: unknown } | string | undefined
  const subject = given ? subjectOf(typeof given === 'string' ? given : given.url, typeof given === 'string' ? undefined : given.title) : subjectFrom(o.event, on1 && { pr: prOf(on1.id), prUrl: on1.prUrl, issue: on1.issue })
  if (given && !subject) throw new Error('subject: the address of a pull request or an issue')
  const task = String(o.task ?? '').trim()
  const start = wf.blocks.find(b => b.kind === 'start')
  if (start?.input === 'task' && !task) throw new Error('what should it work on? (a task)')
  const inputs = inputVals(start?.inputs, Object.fromEntries(Object.entries(o.inputs ?? {}).map(([k, v]) => [k, String(v ?? '')]))) // defaults, checked: {{inputs.NAME}}
  const budget: Budget | string | undefined = o.budget === undefined ? wf.budget : String(o.budget).trim() ? budgetOf(String(o.budget)) : undefined
  if (typeof budget === 'string') throw new Error(budget)
  // an agent's run: the user's budget, or a tighter one (each part at most the file's), never none or more
  const own = wf.budget
  if (o.by === 'agent' && own && (['ms', 'usd'] as const).some(k => own[k] !== undefined && !((budget?.[k] ?? Infinity) <= own[k]!))) throw new Error(`an agent can't raise ${wf.name}'s budget (${budgetText(own)}): give a lower one, or none`)
  // past at once: queued, behind the others waiting (a slot that frees goes to the oldest: next)
  const atOnce = wf.runs ?? RUNS_AT_ONCE
  const busy = runs().filter(r => slotted(r) && runOf(r, wf)).length
  const ahead = runs().filter(r => r.status === 'queued' && runOf(r, wf)).length
  const back = runs().some(r => live(r) && r.wait?.kind === 'slot' && runOf(r, wf)) // one back from a wait goes first (next)
  const queue = busy >= atOnce || ahead > 0 || back
  if (queue && ahead >= QUEUE_MAX) throw new Error(`${wf.name} has ${ahead} runs waiting their turn already (at once: ${atOnce}): stop one, or wait`)
  const { source, project, path, text, problems, byAgent: _, untrusted: _u, changed: _c, skipped: _s, stats: _t, events: _e, ...flow } = wf
  const r: FlowRun = { id: randomUUID().slice(0, 8), workflow: wf.id, source, flow: JSON.parse(JSON.stringify(flow)), project: proj.id, ...(pick && { pick: pick.id }), where: wf.where, session: wf.session, ...(o.dry && { dry: true }), task, trigger: o.trigger || 'you', ...((o.agent || o.by === 'agent') && { by: o.agent || 'agent' }), ...(o.evWs && { evWs: o.evWs }), ...(o.hops && { hops: o.hops }), status: queue ? 'queued' : 'running', visits: {}, vars: { task, project: proj.name, ...inputs, ...(o.event && eventVars(o.event)) }, tabs: {}, turns: 0, decisions: [], log: [], started: Date.now() }
  if (old) r.of = old.id
  if (subject) r.subject = subject
  ;(tz => tz && (r.tz = tz))((typeof o.tz === 'string' && zoneOf(o.tz)) || wf.tz) // W17
  if (typeof o.check === 'string' && o.check) r.vars.check_output = r.vars['check.output'] = scrub(r, o.check.slice(0, ANSWER_MAX + 100)) // W18; W26: as the schedule's prompt spells it too
  if (o.fromBot) (b => b && (r.fromBot = { id: b.id, name: b.name, ...(t => t && { thread: t })(botThreadOf(o.fromChat)) }))(state.bots?.find(x => x.id === o.fromBot))
  if (o.by !== 'agent') Object.assign(r, breaksOf(o))
  if (lined.inner.length) Object.assign(r, { inner: lined.inner, calls: lined.calls })
  for (const k of yours) r.tabs[k] = mine!.id
  if (budget) (r.budget = { ...budget }), (r.flow.budget = { ...budget }) // the run's copy: Give it more raises it by half of this
  else delete r.flow.budget
  const kept = old && o.from ? carryFromRun({ vars: old.vars, visits: old.visits, left: old.decisions, blocks: [...old.flow.blocks, ...(old.inner ?? [])] }, [...r.flow.blocks, ...lined.inner]) : undefined // W13: what still fits the file as it is now
  if (old && o.from && kept) Object.assign(r, { first: o.from.block, vars: { ...kept.vars, ...r.vars }, visits: kept.visits, tabs: { ...old.tabs }, ...(old.resume && { resume: { ...old.resume } }) }) // its state, that block next
  runs().push(r)
  say(r, `${wf.name}${r.dry ? ' (dry run)' : ''}: ${task || 'started'}${old ? (o.from ? ` (from run ${old.id}, at ${blockName(blockOf(r, o.from.block)!)})` : ` (again: run ${old.id})`) : ''}`)
  const [calls, others] = [true, false].map(c => (kept?.dropped ?? []).filter(k => (blockOf(r, k.slice(6, -5))?.kind === 'call') === c)) // steps.<id>.json; W19: a call's, its workflow's schema
  for (const k of calls) say(r, `not carried over: ${k.slice(6, -5)} schema changed`)
  if (others.length) say(r, `not carried over, as their blocks or schemas changed since: ${others.join(', ')}`)
  if (r.dry && never.length) say(r, `dry run: ${never.join(', ')} would run with bypass permissions (never asks)`)
  if (r.budget) say(r, `budget: ${budgetText(r.budget)}${r.dry ? " (a dry run doesn't stop for it)" : ''}`)
  if (yours.length) say(r, `its ${yours.map(k => k.slice(4)).join(', ')} blocks in your tab ${mine!.name}`)
  if (queue) {
    say(r, `queued: ${busy} going (at once: ${atOnce})${ahead ? `, ${ahead} ahead of it` : ''}`)
    touch()
    if (busy < atOnce) next() // a slot free: the oldest waiting goes first
    return r
  }
  touch()
  return begin(r)
}

// W7: a simulation: the engine's way through the blocks (visits, max, retries, Pause, ends) with nothing run: no
// workspace, tab, process, request, notification or phone push. Each block's way: a block with one takes it; else your
// answer (its exit, or a list by visit, the last for the rest); else the way the from run went at that visit; else it
// asks you which (wait sim). Kept out of at once and the queue (going), stats (tally), events, schedules and budgets; a
// schedule or an event never starts one (only flowStart's simulate). Not refused for trust: nothing of it runs, not even
// a case's js (a choice or a case takes a way as any block does)
const SIM_STEPS = 500 // blocks a simulation goes through at most: answers that go round a loop for ever stop there
const SIM_SENT = 200
const SIM_WHAT = 8000
function simAnswers(v: unknown, wf: Workflow) {
  if (v == null) return undefined
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('answers? { block: exit } (or a list of exits, one per visit)')
  const out: Record<string, string | string[]> = {}
  for (const [id, a] of Object.entries(v as Record<string, unknown>)) {
    const b = wf.blocks.find(x => x.id === id)
    if (!b) throw new Error(`${id}: no such block in ${wf.name}`)
    const ways = exitsOf(b).filter(e => !e.max).map(e => e.name)
    const list = (Array.isArray(a) ? a : [a]).map(x => String(x ?? '').trim())
    const bad = list.find(x => !ways.includes(x))
    if (!list.length || bad !== undefined) throw new Error(`${id}=${bad ?? ''}? its ways: ${ways.join(', ') || 'none'}`)
    out[id] = Array.isArray(a) ? list : list[0]
  }
  return Object.keys(out).length ? out : undefined
}
function simStart(o: Start) {
  const ws = o.ws ? findWs(o.ws) : undefined
  const project = ws?.project ?? o.project
  if (!project) throw new Error('which project? (or a workspace: ws)')
  if (!o.workflow) throw new Error('which workflow?')
  const wf = flowFind({ id: o.workflow, source: o.source, project })
  if (wf.source === 'builtin') throw template(wf.name)
  if (wf.problems.length) throw new Error(`${wf.name} can't run: ${wf.problems[0]}`)
  const proj = findProject(project)
  const old = o.simulate!.from ? flowGet({ id: String(o.simulate!.from) }) : undefined
  if (old && !runOf(old, wf)) throw new Error(`run ${old.id} is ${old.flow.name}'s, not ${wf.name}'s`)
  const lined = inlined(wf)
  const answers = simAnswers(o.simulate!.answers, { ...wf, blocks: [...wf.blocks, ...lined.inner] }) // a called block's too, <call>/<id>
  const task = String(o.task ?? '').trim()
  const start = wf.blocks.find(b => b.kind === 'start')!
  const inputs = inputVals(start.inputs, Object.fromEntries(Object.entries(o.inputs ?? {}).map(([k, v]) => [k, String(v ?? '')])))
  const { source, path, text, problems, byAgent: _, untrusted: _u, changed: _c, skipped: _s, stats: _t, events: _e, budget: _b, ...flow } = wf
  const r: FlowRun = { id: randomUUID().slice(0, 8), workflow: wf.id, source, flow: JSON.parse(JSON.stringify(flow)), project: proj.id, where: wf.where, session: wf.session, sim: { ...(old && { from: old.id }), ...(answers && { answers }), ...(o.simulate!.fixture && { fixture: String(o.simulate!.fixture) }), n: {}, sent: [] }, task, trigger: 'simulate', ...((o.agent || o.by === 'agent') && { by: o.agent || 'agent' }), status: 'running', visits: {}, vars: { task, project: proj.name, ...inputs, ...(o.event && eventVars(o.event)) }, tabs: {}, turns: 0, decisions: [], log: [], started: Date.now() }
  if (lined.inner.length) Object.assign(r, { inner: lined.inner, calls: lined.calls })
  runs().push(r)
  say(r, `${wf.name} (simulated): ${task || 'started'}`)
  say(r, `nothing runs: each block's way is ${answers ? 'your answer, else ' : ''}${old ? `the way run ${old.id} went, else ` : ''}yours to pick`)
  touch()
  enter(r, start)
  return r
}
// what a block would have been sent: an agent's prompt, a command, a request, an AI call's prompt, an ask's question
function simWhat(r: FlowRun, b: Block, vars: Record<string, string>): string {
  const f = (t?: string) => (t ? fill(t, vars) : '')
  switch (b.kind) {
    case 'agent': {
      const acts = (l?: RunAction[]) => l?.filter(a => a.target !== 'shell')
      const action = findAction(acts(state.settings?.actions), acts(state.projects.find(p => p.id === r.project)?.config?.actions), b.use)
      return [`${b.agent || 'claude'}${b.consult ? ' (a consult, no tab)' : ''}${b.use && !action ? ` (no agent action “${b.use}” here)` : ''}:`, ...[action && stamp(action.text, Date.now()), b.text].filter(t => t?.trim()).map(t => dataFill(r, t!, vars)), answerAsk(b)].filter(Boolean).join('\n\n')
    }
    case 'run':
      return `$ ${f(b.cmd)}`
    case 'llm':
      return [b.system && `system: ${dataFill(r, b.system, vars)}`, dataFill(r, b.text ?? '', vars), (b.schema || b.out?.length) && answerAsk(b)].filter(Boolean).join('\n\n')
    case 'decide':
      return [...(b.qs ?? []).map(q => `${q.name}?`), f(b.text)].filter(Boolean).join('\n')
    case 'webhook':
      return `${b.method ?? 'POST'} ${f(b.url)}${b.from ? `\nbody: ${f(b.from)}` : b.text ? `\n${f(b.text)}` : ''}`
    case 'action':
      return `${ACTIONS[b.action!] ?? b.action}${b.text ? `: ${f(b.text)}` : ''}`
    case 'popup':
      return [f(b.title) || blockName(b), f(b.text), f(b.files), b.schema && `its form: ${schemaFields(b.schema).slice(1).map(x => x.name.slice(5)).join(', ')}`].filter(Boolean).join('\n\n')
    case 'ask':
      return [f(b.question), f(b.show)].filter(Boolean).join('\n\n')
    case 'save':
      return b.link ? `link ${f(b.link)}` : `${f(b.file)}${b.from ? ` (from ${f(b.from)})` : ''}`
    case 'extension':
      return `fetch ${b.extension ?? ''}`
    case 'call':
      return [`run ${b.workflow ?? ''}`, ...Object.entries(b.with ?? {}).map(([k, v]) => `${k}: ${dataFill(r, v, vars)}`)].join('\n') // in a for-each's body alone: elsewhere its blocks are simulated
    case 'parallel':
      return (b.children ?? []).map(c => `${blockName(c)}: ${simWhat(r, c, vars)}`).join('\n\n')
    case 'each': {
      // its count and its first item: what the body would get first
      const { items, all, cap } = eachList(b, vars)
      if (!items.length) return 'no items'
      const v = { ...vars, ...itemVars(b.as || 'item', items[0]) }
      return [`${items.length} item${items.length === 1 ? '' : 's'}${all > cap ? ` (of ${all}: max ${cap})` : ''}, the first: ${clip(items[0], 200)}`, ...(b.children ?? []).map(c => `${blockName(c)}: ${simWhat(r, c, v)}`)].join('\n\n')
    }
    default:
      return '' // start, choice, case, wait: nothing goes out
  }
}
async function simWork(r: FlowRun, b: Block, vars: Record<string, string>) {
  await null // a step a microtask: a long way through doesn't grow the stack
  if (!live(r) || r.cur !== b.id) return
  const sim = r.sim!
  if ((sim.steps = (sim.steps ?? 0) + 1) > SIM_STEPS) return stuck(r, b, `${SIM_STEPS} blocks simulated: the answers go round a loop`)
  const n = (sim.n[b.id] = (sim.n[b.id] ?? 0) + 1)
  const what = redact(scrub(r, simWhat(r, b, vars).trim())).slice(0, SIM_WHAT) // filled in: the env's values and a secret's shape masked
  if (what) (sim.sent = [...sim.sent, { block: b.id, n, what }].slice(-SIM_SENT))
  say(r, `${blockName(b)}${what ? ' would be sent' : ''} (simulated)`, what)
  const ways = exitsOf(b).filter(e => !e.max).map(e => e.name)
  const a = sim.answers?.[b.id]
  const given = Array.isArray(a) ? a[Math.min(n, a.length) - 1] : a
  const was = sim.from ? runs().find(x => x.id === sim.from)?.decisions.filter(d => d.block === b.id && ways.includes(d.exit))[n - 1] : undefined
  if (b.kind === 'popup' && b.schema) formKept(r, b, Object.fromEntries(askForm(b.schema).flatMap(f => (f.default === undefined ? [] : [[f.name, f.default]])))) // W36: its fields' defaults; the rest empty: what tests one is yours to pick
  if (ways.length === 1) return leave(r, b, ways[0], 'its one way')
  if (given !== undefined) return leave(r, b, given, `your answer${Array.isArray(a) ? ` (visit ${n})` : ''}`)
  if (was) return leave(r, b, was.exit, `as run ${sim.from} went (visit ${n})`)
  const how = await simDecide(r, b, vars).catch(() => undefined)
  if (!live(r) || r.cur !== b.id) return // stopped meanwhile (a matches test waits on the worker)
  if (how) return leave(r, b, how.exit, how.why)
  ask(r, 'sim', `${blockName(b)}: which way does it go?`, what || undefined, [...ways, 'Stop the run'])
}
// a choice's or a case's way worked out as a run would (held: a matches test in the worker), when every value it tests
// is known: a Start's input, the task, an event's field (a fixture's too), a variable a block before set. A js: branch
// (it runs only in a real run), a value nothing simulated set, or an empty one (Simulate's task not given), is yours to
// pick: undefined
const simDecide = (_r: FlowRun, b: Block, vars: Record<string, string>) => simWay(b, vars, held)

// a run gets its workspace (the one it was given, checked again: a queued one waited; else a new worktree or the
// folder's own) and enters its start
async function begin(r: FlowRun) {
  let ws: Workspace
  try {
    ws = r.pick ? picked(r.pick, undefined, r) : r.where === 'worktree' ? await wsNew({ project: r.project, preset: 'none', name: taskTitle(r.task, 5) || r.workflow, flow: r.id, hops: hop(r), agent: r.by }) : await wsNew({ project: r.project, local: true, preset: 'none', hops: hop(r), agent: r.by }) // an agent's run: its workspace.new is the agent's
  } catch (e) {
    finish(r, 'failed', `no workspace: ${(e as Error).message}`)
    throw e
  }
  r.ws = ws.id
  if (r.where === 'worktree' && !r.pick) {
    ws.flow = r.id // its row's mark: made by this run (wsNew set it already, before its events)
    const task = /^schedule (\S+)$/.exec(r.trigger)?.[1]
    if (task) ws.flowTask = task // W46
  }
  if (r.fromBot && !r.pick) botMade(ws, r.fromBot.id, undefined, { thread: r.fromBot.thread }) // W9: a bot's run's own workspace is the bot's: its turns wake it too
  if (r.first && r.of && ws.flow === r.of) ws.flow = r.id // Run from here in the worktree its run made: this one's now
  say(r, `in ${ws.name ?? ws.id} (${ws.kind === 'worktree' ? `worktree, branch ${ws.branch}` : 'the project folder'}${r.first ? ', its run’s' : r.pick ? ', the one you picked' : ''})`)
  enter(r, (r.first && blockOf(r, r.first)) || r.flow.blocks.find(b => b.kind === 'start')!)
  return r
}

// the oldest queued run of each workflow with a slot free begins (finish's, and flowTick's in case)
function next() {
  if (!flowsOn(state.settings)) return
  const held = new Set<string>() // a workflow whose first waiting (queueOrder) can't go: none after it goes either (each pins its at once)
  // first the runs back from a wait that freed their slot (the longest waiting first), then the queued ones
  for (const r of runs().filter(x => live(x) && x.wait?.kind === 'slot').sort((a, b) => (a.at ?? 0) - (b.at ?? 0))) {
    const k = `${r.source}/${r.source === 'project' ? r.project : ''}/${r.workflow}`
    const w = r.wait as Extract<FlowWait, { kind: 'slot' }>
    const b = blockOf(r, w.block)
    if (held.has(k) || !b || !slotFree(r)) {
      held.add(k)
      continue
    }
    Object.assign(r, { status: 'running' as FlowStatus, wait: undefined })
    say(r, 'its turn again: a slot freed')
    enter(r, b, !!w.again)
  }
  for (const r of runs().filter(x => x.status === 'queued').sort(queueOrder)) {
    const k = `${r.source}/${r.source === 'project' ? r.project : ''}/${r.workflow}`
    if (held.has(k) || !slotFree(r)) {
      held.add(k)
      continue
    }
    r.status = 'running' // going now: the next one counts it
    delete r.promoted
    say(r, 'its turn: a slot freed')
    touch()
    begin(r).catch(() => {}) // a failure ends it, in its log
  }
}

// cut: a restart's, the block it cut short: it finishes first, a pause asked for waits until after it
function enter(r: FlowRun, b: Block, again = false, cut = false): void {
  if (!live(r)) return
  if (r.pre && b.id !== r.pre.block && b.id !== r.pre.from) (say(r, `your early answer to ${r.pre.block} was dropped: the run went to ${blockName(b)} instead`), delete r.pre) // X41: its agent failed, or went elsewhere
  if (r.hold && !cut) return park(r, b, again) // Pause after this block: the one before is done, this one waits for Resume
  if (!cut && r.past !== b.id && (r.stepMode || r.breakpoints?.includes(b.id))) return park(r, b, again, undefined, r.stepMode ? 'step' : 'breakpoint')
  // back from a wait that freed its slot and the workflow's at once is full now: it waits for one, ahead of the queue
  if (!r.sim && !slotFree(r)) {
    Object.assign(r, { status: 'waiting' as FlowStatus, at: Date.now(), wait: { kind: 'slot', block: b.id, ...(again && { again }) } })
    say(r, `waits for a slot (at once: ${r.flow.runs ?? RUNS_AT_ONCE}) before ${blockName(b)}`)
    return touch()
  }
  r.past = undefined // in: its breakpoint holds again next time
  if (!again) {
    const n = (r.visits[b.id] ?? 0) + 1
    if (b.max && n > b.max.n) {
      decide(r, b, `after ${b.max.n}`, `ran ${b.max.n} times`)
      say(r, `${blockName(b)} ran ${b.max.n} times: ${b.max.to ? `on to ${blockName(blockOf(r, b.max.to)!)}` : 'asks you'}`)
      return b.max.to ? enter(r, blockOf(r, b.max.to)!) : stuck(r, b, `${blockName(b)} ran ${b.max.n} times`)
    }
    r.visits[b.id] = n
    ;(r.nth ??= {})[b.id] = (r.nth[b.id] ?? 0) + 1
    if (r.tries?.[b.id]) delete r.tries[b.id] // entered anew: its tries again are its own
    if (r.par?.[b.id]) delete r.par[b.id] // and a parallel's children all run again
    if (r.parAt?.[b.id]) delete r.parAt[b.id] // in tabs of their own
    if (r.each?.[b.id]) delete r.each[b.id] // and a for-each block's items from their first
  }
  if (spend(r)) return budgetAsk(r, b) // its visit counted: Give it more enters it again without one
  Object.assign(r, { cur: b.id, at: Date.now(), wait: undefined, status: 'running' })
  spanOpen(r, b, cut)
  touch()
  work(r, b).catch(e => stuck(r, b, `${blockName(b)}: ${(e as Error).message}`))
}

function leave(r: FlowRun, b: Block, exit: string, why: string, you = false, detail?: string): void { // detail: why in full, in the log
  if (r.meter?.block === b.id) counted(r) // its agent's turn, ended (or given up on): its cost, even when the run moved on
  if (!live(r) || r.cur !== b.id || r.wait?.kind === 'hold') return // a late event: the run moved on, ended, or is parked
  why = scrub(r, why) // it quotes an answer: kept (a decision, a stuck card), so masked as the log is
  if (b.schema && BAD_EXITS.includes(exit)) keepVars(r, b, {})
  const usd = spanClose(r, b.id)?.cost
  if (!you && BAD_EXITS.includes(exit) && retry(r, b, why, usd)) return
  decide(r, b, exit, why, you, usd)
  say(r, `${blockName(b)} → ${exit}: ${why}`, detail)
  const host = hostOf(r, b.id)
  if (host) return eachStep(r, host, b, exit, why) // a for-each block's body: its next block, or the next item
  const e = exitsOf(b).find(x => x.name === exit)
  if (!e?.to && BAD_EXITS.includes(exit)) return stuck(r, b, `${blockName(b)}: ${why}`)
  if (!e?.to && scopeOf(b.id)) return back(r, b, 'ok', `${blockName(b)}'s ${exit} leads nowhere: the end`)
  if (!e?.to) return r.hold ? park(r, undefined, false, `${blockName(b)}'s ${exit} leads nowhere: the end`) : finish(r, 'done', `${blockName(b)}'s ${exit} leads nowhere: the end`) // parked: no archive before Resume
  enter(r, blockOf(r, e.to)!)
}

// the run's time (shared barsOf): a span as a block is entered (a try again, a Try again: a new one; a restart's resume,
// cut: the one it cut goes on), ended as it leaves (finish: every open one), its waits as r.wait moves (touch)
const parentOf = (r: FlowRun, id: string) => hostOf(r, id)?.id ?? scopeOf(id)
function spanOpen(r: FlowRun, b: Block, cut: boolean) {
  const open = r.spans?.findLast(x => x.block === b.id && x.end === undefined)
  if (open && cut) return
  if (open) spanEnd(r, open, Date.now())
  const spans = (r.spans ??= [])
  const parent = parentOf(r, b.id)
  spans.push({ block: b.id, ...(parent && { parent }), start: Date.now(), c0: costNow(r) })
  if (spans.length > SPANS_MAX) spans.splice(0, spans.length - SPANS_MAX)
}
function spanEnd(r: FlowRun, sp: Span, at: number, cost = costNow(r) - (sp.c0 ?? costNow(r))) {
  sp.end = at
  for (const w of sp.waits ?? []) w.end ??= at
  if (cost > 0) sp.cost = +cost.toFixed(6)
  delete sp.c0
}
const spanClose = (r: FlowRun, id: string) => (sp => sp && (spanEnd(r, sp, Date.now()), sp))(r.spans?.findLast(x => x.block === id && x.end === undefined)) // the span it closed (its cost: decide's)
// on you: an ask, a confirm, a stuck one's, a simulation's, a model's or an agent's question; on CI: a wait block's
const WAITS_YOU = ['ask', 'confirm', 'stuck', 'sim', 'decide', 'agent-ask']
function trackWait(r: FlowRun) {
  if (!live(r)) return
  const sp = r.spans?.findLast(x => x.block === r.cur && x.end === undefined)
  if (!sp) return
  const k = r.wait && WAITS_YOU.includes(r.wait.kind) ? 'you' : r.wait?.kind === 'wait' ? 'ci' : r.wait?.kind === 'timer' ? 'timer' : undefined
  const open = (w => (w && w.end === undefined ? w : undefined))(sp.waits?.at(-1))
  if (open?.kind === k) return
  const now = Date.now()
  if (open) open.end = now
  if (k) (sp.waits ??= []).push({ kind: k, start: now, ...(r.wait?.kind === 'timer' && { until: r.wait.until }) })
}

// Pause after this block (flowHold): parked before b (cur, not entered: no visit counted, nothing of it runs), or
// before the run's end (b none: end, finish's words). Its working time stops (sample: running only); Resume enters it
function park(r: FlowRun, b: Block | undefined, again: boolean, end?: string, brk?: 'breakpoint' | 'step') {
  sample(r) // its working time up to now
  delete r.hold
  Object.assign(r, { status: 'paused' as FlowStatus, at: Date.now(), wait: b ? { kind: 'hold', ...(again && { again }), ...(brk && { brk }) } : { kind: 'hold', end }, ...(b && { cur: b.id }) })
  say(r, `${brk === 'breakpoint' ? 'at a breakpoint: ' : brk === 'step' ? 'stepped: ' : ''}paused before ${b ? blockName(b) : 'the end'}: Resume goes on from there`)
  touch()
  freed()
  if (brk && !r.sim) flowBreakPush({ id: r.id, name: r.flow.name, ws: r.ws, project: r.project, quick: quickWait(r) }, b ? blockName(b) : 'the end', redact(scrub(r, varsPeek(r.vars)))) // its tap: flowHooks.hold
}

// retry: a bad exit with tries left enters the block again after a wait (RETRY_WAIT), not counted as a visit (an agent's
// try is a turn, though); a run block's retry on: only those exit codes. The wait is r.wait's, so flowTick (and a
// restart) takes it up too
function retry(r: FlowRun, b: Block, why: string, usd?: number) {
  const n = r.tries?.[b.id] ?? 0
  if (r.sim || !b.retry || !RETRY_KINDS.includes(b.kind) || n >= b.retry) return false // a simulated way is the block's last (a run's recorded one came after its tries)
  if (b.kind === 'run' && b.retryOn?.length && !b.retryOn.includes(Number(r.vars[`steps.${b.id}.code`]))) return false
  const secs = RETRY_WAIT[Math.min(n, RETRY_WAIT.length - 1)]
  ;(r.tries ??= {})[b.id] = n + 1
  const until = Date.now() + secs * 1000
  Object.assign(r, { status: 'running' as FlowStatus, wait: { kind: 'retry', until } })
  decide(r, b, 'retry', `${why}: tries again (${n + 2} of ${b.retry + 1})`, false, usd)
  say(r, `${blockName(b)}: tries again (${n + 2} of ${b.retry + 1}) in ${secs} s: ${why}`)
  touch()
  setTimeout(() => again(r, b, until), secs * 1000)
  return true
}
// the try again it waited for, unless the run stopped or moved on meanwhile (or an earlier timer finds a later wait)
function again(r: FlowRun, b: Block, until?: number) {
  if (!live(r) || r.cur !== b.id || r.wait?.kind !== 'retry' || (until !== undefined && r.wait.until !== until)) return
  enter(r, b, true)
}

async function work(r: FlowRun, b: Block) {
  const vars = varsOf(r)
  if (r.sim && b.kind === 'wait' && b.pause) return leave(r, b, 'pass', `wait ${pauseText(b.pause)}: skipped (simulated)`) // W9
  if (r.sim && b.kind !== 'end' && b.kind !== 'call') return simWork(r, b, vars) // a call: its blocks are simulated
  if (dayHolds(r, b)) return sample(r), Object.assign(r, { status: 'paused' as FlowStatus, wait: { kind: 'day' } }), say(r, `${blockName(b)}: ${DAY_WAITS}`), touch() // A333: flowTick goes on
  switch (b.kind) {
    case 'parallel':
      return parallel(r, b, vars)
    case 'each':
      return eachIn(r, b, vars)
    case 'call':
      return callIn(r, b, vars)
    case 'start':
      return leave(r, b, 'next', r.dry ? 'started (dry run: outward actions are said, not done)' : 'started')
    case 'end':
      if (scopeOf(b.id)) return back(r, b, b.result === 'stopped' || b.result === 'failed' ? 'fail' : 'ok', fill(b.text ?? '', vars).trim().slice(0, 500) || blockName(b)) // a called workflow's: back to its call
      // its words (none: its name) end the log, and the notification it asks for
      return finish(r, b.result === 'stopped' ? 'stopped' : b.result === 'failed' ? 'failed' : 'done', fill(b.text ?? '', vars).trim().slice(0, 500) || blockName(b), b.notify, b.notify && b.phone, b)
    case 'agent':
      return b.consult ? consulted(r, b) : agent(r, b)
    case 'run':
      return command(r, b)
    case 'bot':
      return sent(r, b, botSend(r, b, vars))
    case 'llm':
      return sent(r, b, llmSend(b, outVars(r, vars), `${r.flow.name} · ${blockName(b)}`, (t, v) => dataFill(r, t, v)))
    case 'decide':
      return sent(r, b, decideSend(b, outVars(r, vars), scrub(r, before(r, vars)), `${r.flow.name} · ${blockName(b)}`))
    case 'webhook': {
      const ws = wsOf(r)
      const send = hookSend(b, outVars(r, vars), envOf(ws), ws?.path, outVars(r, runBody(r)), orderKey(r, b))
      return r.dry ? leave(r, b, 'ok', send.dry) : sent(r, b, send)
    }
    case 'choice': {
      const want = b.value ?? ''
      const yes = await held(valueOf(r, vars, b.of), b.test, want)
      if (!live(r) || r.cur !== b.id) return // stopped meanwhile (a matches test waits on the worker)
      const opt = b.options![yes ? 0 : 1]
      const v = valueOf(r, vars, b.of)
      if (NUM_TESTS.includes(b.test ?? '')) return leave(r, b, opt.label, `${b.of} is ${sawOf(v)}: ${yes ? '' : 'not '}${b.test} ${want}`)
      return leave(r, b, opt.label, `${b.of} ${yes ? '' : "doesn't "}${b.test === 'matches' ? 'match' : b.test === 'equals' ? 'equal' : 'contain'}${yes ? (b.test === 'matches' ? 'es' : 's') : ''} "${want}" (${sawOf(v)})`) // W16: what it was: "true" isn't "yes"
    }
    case 'case': {
      // the first branch that holds, else the last (check: else is there, last)
      for (const o of b.options ?? []) {
        const br = branchOf(o.label)
        if (!br) throw new Error(`“${o.label}” isn't a branch`)
        if (br === 'else') return leave(r, b, o.label, 'nothing above matched: else')
        if (br.test === 'js') {
          const yes = await js(br.value, vars)
          if (!live(r) || r.cur !== b.id) return // stopped meanwhile
          if (yes) return leave(r, b, o.label, `js: ${clip(br.value, 60)}`)
          continue
        }
        const of = br.of ?? b.of ?? ''
        const v = valueOf(r, vars, of)
        const yes = await held(v, br.test, br.value)
        if (!live(r) || r.cur !== b.id) return // stopped meanwhile
        if (yes) return leave(r, b, o.label, `${of} ${br.test === 'matches' ? 'matches' : br.test} ${NUM_TESTS.includes(br.test) ? br.value : `"${br.value}"`} (${sawOf(v)})`)
      }
      throw new Error('no branch matched, and no else')
    }
    case 'ask': {
      // X41: answered early (flowPreAnswer): used now, when it asks just what it did then
      const p = r.pre
      if (p?.block === b.id) {
        delete r.pre
        if (p.q === fill(b.question ?? '', vars) && (b.options ?? [])[p.n]?.label === p.label) return (r.vars.answer = p.label), say(r, `${blockName(b)}: used your early answer`), leave(r, b, p.label, `you, early: ${p.label}`, true)
        say(r, `${blockName(b)}: your early answer was dropped: it asks something else now`)
      }
      // W8: wait: a deadline (absolute: a restart keeps it), then its else; remind: before it
      const until = b.deadline && b.fallback ? Date.now() + b.deadline * 60000 : undefined
      return ask(r, 'ask', fill(b.question ?? '', vars), fill(b.show ?? '', vars), (b.options ?? []).map(o => o.label), until ? { until, fallback: b.fallback, ...(b.remind && { remindAt: until - b.remind * 60000 }) } : undefined)
    }
    case 'action':
      if (OUTWARD.includes(b.action!) && b.confirm !== false && !r.dry) return ask(r, 'confirm', `${ACTIONS[b.action!]}?`, b.action === 'ship' ? `Commit message: ${fill(b.text || '{{task}}', vars)}` : undefined, ['Do it', 'Stop the run'])
      return act(r, b)
    case 'wait':
      if (b.pause) return pause(r, b)
      r.wait = { kind: 'wait' }
      touch()
      return waitTick(r, b, Date.now()) // it asks for a scan: its state now, not at the minute's
    case 'save':
      return keep(r, b, vars)
    case 'extension':
      return extension(r, b)
    case 'popup': {
      // a window in Laki, read and closed: the run goes on
      const title = fill(b.title ?? '', vars).trim() || blockName(b)
      const body = fill(b.text ?? '', vars).slice(0, SHOWN_MAX)
      r.shown = [...(r.shown ?? []), { at: Date.now(), block: b.id, title, body }].slice(-20)
      if (b.files || b.schema) return showYou(r, b, vars, title, body)
      say(r, `${blockName(b)}: shows you “${clip(title, 80)}”`, body)
      broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'show', name: r.flow.name, text: title, body, notify: !!b.notify, popover: !!b.popover, modal: b.modal !== false })
      if (b.notify && b.phone && !wsHidden(wsOf(r))) flowPhone(r.flow.name, wsOf(r)?.name, 'shows you', body ? `${title}\n${body}` : title) // W32: its body too
      return leave(r, b, 'next', `showed you “${clip(title, 60)}”`)
    }
  }
}

// W36: a Show you block with files, two of them compared or a form: alerts.ts' popupShow, its files as the run's
// workspace's own agent may show them (its folder and its storage, no secrets): one it may not, none or several by that
// name: the run asks you. A form waits as an ask does, holding nothing: what you fill in is steps.<id>.json and its
// fields; its window closed, timed out or gone with a restart, or no window of Laki's open: Show it again on the run
async function showYou(r: FlowRun, b: Block, vars: Record<string, string>, title: string, body: string) {
  const ws = wsOf(r)
  if (!ws || ws.archived) throw new Error('its workspace is gone')
  kill0(r)
  const files = filesOf(fill(b.files ?? '', vars))
  say(r, `${blockName(b)}: shows you “${clip(title, 80)}”`, [body, files.join('\n')].filter(Boolean).join('\n\n'))
  const up = clients.size > 0 && !wsHidden(ws)
  const put = (gone?: Promise<void>) => popupShow({ title, body, files, compare: b.compare, form: b.schema, mode: b.modal === false ? 'popover' : 'modal', notify: b.notify, gone }, r.flow.name, ws.id)
  const found = (x: object) => 'ask' in x && new Error(String(x.ask).replace(/: nothing opened\..*$/, ': name one'))
  if (b.notify && b.phone && !b.schema && !wsHidden(ws)) flowPhone(r.flow.name, ws.name, 'shows you', body ? `${title}\n${body}` : title)
  if (!b.schema) {
    const no = up && found(await put())
    if (no) throw no
    return leave(r, b, 'next', up ? `showed you “${clip(title, 60)}”` : `“${clip(title, 60)}”: no window of Laki's open to show it in`)
  }
  const ctl = new AbortController()
  calls.set(r.id, ctl) // the run stopped, or the form shown again: its window closes
  const mine = () => calls.get(r.id) === ctl && live(r) && r.cur === b.id
  const question = `${blockName(b)}: ${clip(title, 80)}`
  const w: FlowWait = { kind: 'stuck', form: true, question, ...(body && { show: body }), options: ['Show it again', 'Stop the run'] }
  Object.assign(r, { status: 'waiting' as FlowStatus, wait: w })
  touch()
  freed()
  const tell = () => (broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'waiting', name: r.flow.name, text: question }), flowAsk({ id: r.id, name: r.flow.name, ws: r.ws }, question, w.options))
  if (!up) tell()
  toBot(r, 'asks the user to fill in a form', question)
  if (!up) return
  try {
    const a = await put(new Promise(ok => ctl.signal.addEventListener('abort', () => ok(), { once: true })))
    if (!mine()) return
    const no = found(a)
    if (no) throw no
    // W67: its window closed or timed out: it waits for you as with none open, so it's told as then
    if (!('values' in a)) return calls.delete(r.id), say(r, `${blockName(b)}: its window went unanswered: Show it again puts it back`), touch(), void (!wsHidden(ws) && tell())
    calls.delete(r.id)
    Object.assign(r, { status: 'running' as FlowStatus, wait: undefined })
    formKept(r, b, a.values as Record<string, unknown>)
    leave(r, b, 'next', `you: ${clip(r.vars[`steps.${b.id}.json`], 80)}`, true)
  } catch (e) {
    if (mine()) stuck(r, b, `${blockName(b)}: ${(e as Error).message}`)
  }
}
const formKept = (r: FlowRun, b: Block, values: Record<string, unknown>) => keepVars(r, b, Object.fromEntries(Object.entries(jsonFields(values)).map(([k, v]) => [`steps.${b.id}.${k}`, v])))

// W9: a wait for a time: its end computed once, as it's reached (in state: a restart keeps it); the run waits holding no
// agent, tab, slot or budget (sample counts running only), then flowTick's timers go on by pass
function pause(r: FlowRun, b: Block) {
  const until = waitEnd(b.pause!, Date.now(), state.settings?.workHours, r.tz)
  if (typeof until !== 'number') return leave(r, b, 'fail', until.error)
  if (until <= Date.now()) return leave(r, b, 'pass', `wait ${pauseText(b.pause!)}: now`)
  Object.assign(r, { status: 'waiting' as FlowStatus, wait: { kind: 'timer', until, from: Date.now(), ...(r.tz && { tz: r.tz }) } })
  say(r, `${blockName(b)}: waits until ${bothClocks(until, r.tz, (t, tz) => new Date(t).toLocaleString(undefined, tz ? { timeZone: tz } : {}))} (${pauseText(b.pause!)})`)
  touch()
  freed()
}
// the runs whose time came, the earliest first: a restart or a sleep past it, at flowTick's first look once the agents'
// tabs are back (RESUME_AFTER)
function timers(now: number) {
  const back = Date.now() >= boot + RESUME_AFTER
  for (const r of runs().filter(x => live(x) && x.status === 'waiting' && x.wait?.kind === 'timer' && now >= x.wait.until && (back || (x.at ?? 0) >= boot)).sort((a, b) => (a.wait as { until: number }).until - (b.wait as { until: number }).until)) {
    const b = blockOf(r, r.cur)
    const until = (r.wait as { until: number }).until
    if (b) Object.assign(r, { status: 'running' as FlowStatus }), leave(r, b, 'pass', `waited until ${new Date(until).toLocaleString()}`)
  }
}
// Continue now (the run's row and page): a waiting one goes on at once; Cancel stops the run. The user's
export function flowWaitEnd(o: { id: string; act?: 'continue' | 'cancel' }) {
  const r = runs().find(x => x.id === o.id)
  if (!r || !live(r)) throw new Error('no such run going')
  if (r.wait?.kind !== 'timer') throw new Error(`${r.flow.name} isn't waiting for a time`)
  const b = blockOf(r, r.cur)
  if (o.act === 'cancel') return finish(r, 'stopped', `${b ? blockName(b) : 'its wait'}: cancelled by you`), { ok: true }
  if (!b) throw new Error('its block is gone')
  r.status = 'running'
  leave(r, b, 'pass', 'you said continue now', true)
  return { ok: true }
}

// an extension: fetched now, waited for, then its data as steps.<id>.data and each field of it as steps.<id>.<field>
async function extension(r: FlowRun, b: Block) {
  const id = b.extension?.trim() ?? ''
  const got = await widgetUse({ id, ws: r.ws }, 'workflow', `${r.flow.name} · ${blockName(b)}`).catch(e => ({ ok: false, error: (e as Error).message, name: id, data: undefined }))
  if (!live(r) || r.cur !== b.id) return // stopped meanwhile
  for (const k of Object.keys(r.vars)) if (k.startsWith(`steps.${b.id}.`)) delete r.vars[k] // a loop's earlier fetch: none of its fields stay, an error's way neither
  if (!got.ok) return leave(r, b, 'error', got.error ?? `${got.name} failed`)
  const text = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v) ?? '').slice(0, ANSWER_MAX)
  r.vars[`steps.${b.id}.data`] = text(got.data)
  if (got.data && typeof got.data === 'object' && !Array.isArray(got.data)) for (const [k, v] of Object.entries(got.data)) if (/^[\w-]{1,40}$/.test(k) && k !== 'data') r.vars[`steps.${b.id}.${k}`] = text(v)
  say(r, `${blockName(b)}: fetched ${got.name}`, r.vars[`steps.${b.id}.data`])
  leave(r, b, 'ok', `fetched ${got.name}`)
}

// what a choice or a case tests: a variable, else a block's answer, else its output (none: empty)
const sawOf = (v: string) => clip(redact(v).replace(/\s+/g, ' ').trim() || 'empty', 60) // a tested value, as the log says it
const valueOf = (_r: FlowRun, vars: Record<string, string>, of = '') => vars[of] ?? vars[`steps.${of}.answer`] ?? vars[`steps.${of}.output`] ?? '' // vars: varsOf's, a call's own inside it

// a save block: text, a file or folder of the workspace into its storage folder (its Artifacts), or a link into its links
async function keep(r: FlowRun, b: Block, vars: Record<string, string>) {
  const ws = wsOf(r)
  const root = ws && storageOf(ws)
  if (!ws || !root) throw new Error('this workspace has no storage folder')
  const link = b.link && fill(b.link, vars).trim()
  if (b.link && !/^https?:\/\/\S+$/i.test(link || '')) throw new Error(`${b.link}${link !== b.link ? ` (${link})` : ''}: not an http(s) link`)
  const name = fill(b.file ?? '', vars).trim()
  if (link) {
    mkdirSync(root, { recursive: true })
    await linkAdd(root, link, basename(name).replace(/\.url$/i, ''))
    r.vars[`steps.${b.id}.output`] = link
    return leave(r, b, 'ok', `linked ${link}`)
  }
  const path = resolve(root, name)
  if (!path.startsWith(root + sep)) throw new Error(`${b.file}: a path in the storage folder`)
  if (proofIn(root, path)) throw new Error(`${b.file}: proof/ is Laki's own (each checked turn's Proof)`)
  mkdirSync(resolve(path, '..'), { recursive: true })
  if (b.from) {
    const top = realpathSync(ws.path)
    const src = resolve(ws.path, fill(b.from, vars).trim())
    if (!existsSync(src)) throw new Error(`${b.from}: no such file in the workspace`)
    const real = realpathSync(src) // a link out of the workspace isn't its file
    if (real === top || !within(top, real)) throw new Error(`${b.from}: a file or folder in the workspace (not all of it)`)
    copyTree(real, path) // a log or build its agent still writes
  } else writeFileSync(path, fill(b.text ?? '', vars))
  r.vars[`steps.${b.id}.output`] = path
  return leave(r, b, 'ok', `${b.from ? 'copied' : 'wrote'} ${basename(path)}`)
}

// ---------- agent blocks: a prompt to a tab, then its turn's end (core's turnEnds)

const tabOf = (id?: string) => state.tabs.find(t => t.id === id)
const alive = (id?: string) => {
  const t = tabOf(id)
  return t && isLive(t) ? t : undefined
}

// ours out of a tab's queue: its block or run ended before its prompt was typed (over a spend cap, behind your turn),
// so it's never typed later for something that's over
function unqueue(tab: string | undefined, text: string | undefined) {
  const t = tabOf(tab)
  if (text === undefined || !t?.queue?.includes(text)) return
  t.queue = t.queue.filter(x => x !== text)
  if (!t.queue.length) delete t.queue
  save()
}
// a tab that just started (a restart resumed it) takes typing once it's drawn: it printed, then half a second quiet
const drawing = (id: string) => (s => !!s && Date.now() - s.born < 10000 && (Date.now() - s.born < 2000 || Date.now() - s.lastOutput < 500))(sessions.get(id))
function agent(r: FlowRun, b: Block) {
  // back after a restart: its tab resumed the chat that has the prompt (the same chat id), so a short line, not a turn
  // of its own; a new chat (a tab that's gone, or one whose chat was) gets the whole prompt
  const back = r.resumed?.block === b.id ? r.resumed : undefined
  r.resumed = undefined // once: a drawing tab's later() puts it back
  const same = back && alive(r.tabs[b.id])
  if (same && back.chat && same.resumeId === back.chat) {
    if (drawing(same.id)) return void (r.resumed = back), later(r, b, agent)
    const queued = !!send(same.id, RESUMED).queued
    if (r.meter?.tab !== same.id) metered(r, b, same, false) // the same chat: its turn's cost from where it began
    say(r, `${blockName(b)}: its chat resumed in ${same.name}: told to finish the step${queued ? ' (queued: it was busy)' : ''}`, RESUMED)
    r.wait = { kind: 'agent', tab: same.id, ...(queued && { queued: RESUMED }), since: Date.now(), used: 0 }
    return touch()
  }
  if (r.turns >= (r.flow.turns ?? TURNS)) return stuck(r, b, `${r.turns} agent turns in this run`, ['Go on', 'Stop the run'])
  const ws = wsOf(r)
  if (!ws || ws.archived) throw new Error('its workspace is gone')
  // use: one of the user's agent actions (Run ▾'s: Settings', the project's), its prompt first, the block's after it
  // Run ▾'s agent actions: Settings' and the project's own (the app's, as Run ▾ has them)
  const agentActs = (l?: RunAction[]) => l?.filter(a => a.target !== 'shell')
  const g = agentActs(state.settings?.actions), own = agentActs(state.projects.find(p => p.id === ws.project)?.config?.actions)
  const action = findAction(g, own, b.use)
  if (b.use && !action) throw new Error(`no agent action “${b.use}” here (Settings › Actions, or the project's)${(x => (x.length ? `: ${x.join(', ')}` : ''))(mergeActions(g, own).map(a => a.slug ?? a.name))}`)
  const vars = varsOf(r)
  const prompt = [...[action && stamp(action.text, Date.now()), b.text].filter(t => t?.trim()).map(t => dataFill(r, t!, vars)), answerAsk(b)].filter(Boolean).join('\n\n')
  delete r.fixing // asked anew: both its tries again
  const preset = b.agent || 'claude'
  const ag = agentOf(preset)
  if (ag === 'command') throw new Error(`${preset} is a command, not an agent: it doesn't say when it's done`)
  const perm = permOf(r.flow, b, ag), fast = b.fast || undefined // addTab checks them, and keeps them for restarts and resumes; none: the profile's
  // session: run (the run's tab of that agent), new (a tab of its own), or another block's tab
  const key = b.session === 'new' ? undefined : b.session && b.session !== 'run' ? b.session : `run:${preset}`
  let tab = key ? alive(r.tabs[key]) : r.tries?.[b.id] || back ? alive(r.tabs[b.id]) : undefined // a try again or a restart: its own tab, session new too
  // a shared session: the last run's tab, when it's in this workspace (runs in: main), else a fork of its chat (claude)
  let forkOf: string | undefined
  if (!tab && key === `run:${preset}` && r.session === 'shared') {
    // this workflow's runs in this project: another repo's chat is no session of this one
    const before = runs().filter(x => x !== r && x.project === r.project && runOf(x, { id: r.workflow, source: r.source, project: r.project }) && x.tabs[key]).sort((a, b) => b.started - a.started)[0]
    const t = before && tabOf(before.tabs[key])
    // its mode, model and effort as the block's now (the file changed since: a fork in the block's); none named: the tab's (W45)
    const same = (k: 'model' | 'effort') => !b[k] || b[k] === (t?.[k] ?? profileOf(preset)?.[k])
    if (t?.workspace === ws.id && same('model') && same('effort') && isLive(t) && t.perm === perm && !!t.fast === !!fast && !runs().some(x => x !== r && live(x) && Object.values(x.tabs).includes(t.id))) tab = t
    else forkOf = t?.resumeId ?? before?.resume?.[key]
  }
  if (tab && drawing(tab.id)) return void (r.resumed = back), later(r, b, agent)
  if (back) say(r, `${blockName(b)}: ${same ? 'a new chat in its tab' : 'its tab is gone'} after the restart: the whole prompt again`)
  let queued = false
  const made = !tab
  if (tab) {
    metered(r, b, tab, false) // its chat's cost before this prompt
    queued = !!send(tab.id, prompt).queued // after the turn under way: until it's typed in, a turn's end isn't ours
    say(r, `${blockName(b)}: to ${tab.name}${queued ? ' (queued: it was busy)' : ''}${action ? ` · ${action.name}` : ''}`, prompt)
  } else {
    tab = addTab(ws.id, { preset, prompt, model: b.model, effort: b.effort, perm, fast, subagents: b.subagents, forkOf, name: key === `run:${preset}` ? undefined : blockName(b), agent: r.by, ...cause(r) })
    const mode = permWords(perm ?? profileOf(preset)?.perm, fast ?? profileOf(preset)?.fast, ag)
    // R8: over a spend cap its prompt waits in the new tab's queue (core's spawnTab), as one sent to a busy tab does
    // (the block's timeout starts once it's typed in: agentTick)
    queued = (capOver(ws.id) || netHolds(tab)) && !!tab.queue?.includes(prompt) // not promptTyped's own moment in the queue; R373: or this Mac offline
    say(r, `${blockName(b)}: a new ${preset} tab, ${tab.name}${mode ? ` (${mode})` : ''}${forkOf ? ' (the last run’s chat, forked)' : ''}${action ? ` · ${action.name}` : ''}${queued ? ` (its prompt waits: ${capOver(ws.id) ? 'over the spend cap' : 'this Mac is offline'})` : ''}`, prompt)
  }
  if (made) metered(r, b, tab, !forkOf) // a new chat costs nothing yet; a fork's copied lines aren't this turn's
  r.tabs[b.id] = tab.id
  if (key) r.tabs[key] = tab.id
  tab.flow = r.id // the session links back to the run
  r.turns++
  r.wait = { kind: 'agent', tab: tab.id, ...(queued && { queued: prompt }), since: Date.now(), used: 0 }
  touch()
}
// an agent block's turn, at each tick: past its timeout, Esc and the error way; silent STALL while it works (its prompt
// typed in, not queued), Laki checks in once, then asks you
type AgentWait = Extract<FlowWait, { kind: 'agent' }>
// W24: the Mac asleep is nobody's time (flowSleep.ts): told to the runs going
export const flowSlept = (from: unknown, to = Date.now(), why = 'Mac slept') => (m => m >= 1 && (runs().forEach(r => live(r) && r.status === 'running' && say(r, `${why} ${m}m: not its time`)), (state.flowNaps = napsGet()), save()))(napAdd(from, to)) // W30: kept for a restart
const usedOf = (w: AgentWait, now: number, r?: FlowRun) => (w.used ?? 0) + awake(w.since ?? r?.at ?? now, now)
const quiet = new Map<string, { sig: string; at: number }>() // by run: its agent's screen as the stall check last saw it, and since when
function agentTick(r: FlowRun, b: Block, w: AgentWait, now: number) {
  const min = b.timeout ?? AGENT_TIMEOUT
  const t = tabOf(w.tab)
  // still in its tab's queue (behind your turn, over a spend cap): its clock starts once it's typed in
  if (w.queued !== undefined && t?.queue?.includes(w.queued)) return void ((w.since = now), quiet.delete(r.id))
  if (riskGate.held?.(w.tab)) return void (w.since = now) // its turn is done and held (Risk Hold): your time, not its
  const used = usedOf(w, now, r)
  if (used > min * 60000) return esc(r, b, w.tab, `no answer after ${min} min`, () => leave(r, b, 'error', `no answer after ${min} min`))
  const s = sessions.get(w.tab)
  if (!s || s.exited || tabStatus(w.tab) !== 'running') return void quiet.delete(r.id)
  // W23: thinking (its working line says so) or summing up its chat (claude's PreCompact, codex's compaction on its last lines) is
  // at work, printing nothing else for minutes: the clock waits, and no nudge lands in the middle of it
  const shown = `${s.title}\n${s.screenText(15)}`
  if (rtOf(w.tab).compacting || busyPhase(shown, t?.preset) === 'thinking' || (BUSY[t?.preset ?? '']?.test(shown) && COMPACTING.test(s.screenText(4)))) return void quiet.set(r.id, { sig: '', at: now })
  // silent: its screen, less the working line (claude's and codex's tick every second) and numbers, the same since
  const sig = s.screenText(40).split('\n').filter(l => !/esc to interrupt/i.test(l)).join('\n').replace(/\d+/g, '')
  const q = quiet.get(r.id)
  if (!q || q.sig !== sig) quiet.set(r.id, { sig, at: s.lastOutput }) // changed: by its last print, near enough
  if (awake(Math.max(quiet.get(r.id)!.at, w.since ?? 0, w.nudged ?? 0), now) < STALL) return
  if (!w.nudged) return nudge(r, b, w, now)
  stuck(r, b, `${blockName(b)}: its agent printed nothing for ${STALL / 60000} minutes, even after Laki checked in`, STALLED, { tab: w.tab, used })
}
// typed into the agent while it works (not whenIdle: that would wait for the turn that doesn't end)
function nudge(r: FlowRun, b: Block, w: AgentWait, now: number) {
  try {
    coreSend({ target: w.tab, text: NUDGE })
  } catch (e) {
    return leave(r, b, 'error', (e as Error).message)
  }
  w.nudged = now
  say(r, `${blockName(b)}: nothing printed for ${STALL / 60000} min: Laki checked in`, NUDGE)
  touch()
}
const flowEsc = (r: FlowRun, tab: string, why: string) => stopTurn(tab, `the workflow “${r.flow.name || r.workflow}”: ${why}`) // LIMITS
// Esc to a tab's turn (as its key: core's input), then what comes next once it's idle (5 s at most): a prompt sent
// sooner would queue behind the turn it stopped
function esc(r: FlowRun, b: Block, tab: string, why: string, then: () => void) {
  flowEsc(r, tab, why)
  r.wait = { kind: 'run' }
  touch()
  const t0 = Date.now()
  const poll = setInterval(() => {
    if (!live(r) || r.cur !== b.id || r.wait?.kind !== 'run') return clearInterval(poll)
    if (tabStatus(tab) === 'running' && Date.now() - t0 < 5000) return
    clearInterval(poll)
    then()
  }, 250)
}
// the block again in half a second (a tab still drawing, a setup script still running)
function later(r: FlowRun, b: Block, f: (r: FlowRun, b: Block) => void) {
  r.wait = { kind: 'run' }
  setTimeout(() => {
    if (!live(r) || r.cur !== b.id || r.wait?.kind !== 'run') return
    try {
      f(r, b)
    } catch (e) {
      stuck(r, b, `${blockName(b)}: ${(e as Error).message}`)
    }
  }, 500)
}
const send = (tab: string, text: string) => coreSend({ target: tab, text, whenIdle: true }) as { queued?: number }

// W2: an agent block's turn's cost (meters.ts: claude's and codex's transcripts, the cost meters' prices): its chat's
// cost as it began (none: its lines from before then, a fork's parent's or one not found yet), then what it grew by.
// A shared or resumed session counts only this turn's. fresh: a new chat (nothing yet)
function metered(r: FlowRun, b: Block, tab: Tab, fresh: boolean) {
  if (r.meter) counted(r) // one before it, left without its end (Try again, a stall's skip): its cost so far
  r.meter = { block: b.id, tab: tab.id, since: Date.now(), ...(fresh ? { from: 0, fromAll: 0 } : turnFrom(tab)) }
}
// its turn ended (or the run left it): the cost into the run's and steps.<id>.cost; an agent with none to read named
function counted(r: FlowRun) {
  const m = r.meter!
  const b = blockOf(r, m.block)
  const c = turnCost(r, true)
  const guess = Math.max(0, (turnCost(r, false, true) ?? 0) - (c ?? 0))
  delete r.meter
  if (!b) return
  if (guess > 1e-9) r.costGuess = (r.costGuess ?? 0) + guess
  if (c === undefined) {
    const ag = agentOf(b.agent)
    if (!(r.uncounted ?? []).includes(ag)) r.uncounted = [...(r.uncounted ?? []), ag]
    return say(r, `${blockName(b)}: its turn's cost unknown (${ag}): ${guess ? `~${dollars(guess)} toward the budget` : 'not counted'}`)
  }
  r.cost = (r.cost ?? 0) + c
  r.vars[`steps.${b.id}.cost`] = String(+c.toFixed(6))
  say(r, `${blockName(b)}: its turn cost ${dollars(c)} at API prices (${dollars(r.cost)} so far)`)
}
const budgetAsked = (w?: FlowWait) => w?.kind === 'stuck' && !!w.options[0]?.startsWith('Give it ')

// a held one's (Risk Hold) once it's kept; undone, its run waits for the agent's next turn
turnEnds.add((tab, o) => unheld(tab, !o.failed && !o.limit, () => turnOver(tab, o), () => runs().filter(r => live(r) && r.wait?.kind === 'agent' && r.wait.tab === tab.id).forEach(r => (say(r, `${tab.name}'s turn was held and you undid it: the run waits for its next one`), touch()))))
function turnOver(tab: Tab, o: { last?: string; limit?: number; failed: boolean }) {
  const par = parEnds.get(tab.id)
  if (par) return void par(o) // a parallel block's agent (agentSend)
  for (const r of runs()) {
    const w = r.wait // its turn: an agent's, one at a limit, a stalled one you're asked about (it answered after all)
    if (!live(r) || !w || !(w.kind === 'agent' || w.kind === 'agent-ask' || w.kind === 'limit' || w.kind === 'stuck') || !w.tab || w.tab !== tab.id) continue
    const b = blockOf(r, r.cur)!
    if (w.kind === 'agent' && w.queued !== undefined && tab.queue?.includes(w.queued)) {
      if (r.meter?.tab === tab.id) Object.assign(r.meter, { since: Date.now(), ...turnFrom(tab) }) // a turn before ours: ours still queued, its cost from here (W2)
      continue
    }
    if (o.limit) {
      Object.assign(r, { status: 'paused' as FlowStatus, wait: { kind: 'limit', tab: tab.id, until: o.limit } })
      say(r, `${blockName(b)}: ${tab.name} hit its usage limit; paused until ${new Date(o.limit).toTimeString().slice(0, 5)}`)
      touch()
      continue
    }
    if (tab.resumeId) for (const [k, id] of Object.entries(r.tabs)) if (id === tab.id && k.startsWith('run:')) (r.resume ??= {})[k] = tab.resumeId
    // JSON mode: its answer is the JSON it ended with (none: its words, and said)
    const a = agentAnswer(b, o, x => scrub(r, x))
    if (a.noJson) say(r, `${blockName(b)}: no JSON in its answer (its words kept)`)
    if (o.last) say(r, `${tab.name} answered`, String(o.last))
    Object.assign(r, { status: 'running' as FlowStatus, wait: undefined })
    if (a.errors.length && r.fixing !== b.id) {
      setTimeout(() => fixTurn(r, b, tab.id, a.errors), AFTER_TURN)
      continue
    }
    delete r.fixing
    keepVars(r, b, a.vars)
    if (b.out?.length) outs(r, b, scrub(r, String(o.last ?? '')))
    const no = o.failed ? `${tab.name} failed: ${clip(o.last ?? '')}` : a.errors.length ? unmatched(b, a.errors, (line, detail) => say(r, line, detail)) : ''
    // on after core's deliver (800 ms: the agent redraws its prompt after the hook), so what was queued goes first
    setTimeout(() => leave(r, b, no ? 'error' : 'next', no || (o.last ? `${tab.name}: “${clip(o.last, 80)}”` : `${tab.name} is done`)), AFTER_TURN)
  }
}

// X22: a block with a schema (shared/jsonSchema.ts): its answer's JSON checked, asked for once more when it doesn't match
// (an agent's: a turn more in the same tab, naming what was wrong, one past the run's turns: at most), then its error way.
// What it gives: flowSchema.ts
function fixTurn(r: FlowRun, b: Block, tab: string, errors: string[]) {
  if (!live(r) || r.cur !== b.id || r.wait) return // stopped, or moved on
  const text = schemaAgain(errors)
  try {
    const queued = !!send(tab, text).queued
    if (queued && r.meter) metered(r, b, tabOf(tab)!, false) // your turn goes first: the first answer's cost counted now
    Object.assign(r, { fixing: b.id, turns: r.turns + 1, wait: { kind: 'agent', tab, ...(queued && { queued: text }), since: Date.now(), used: 0 } satisfies FlowWait })
    say(r, `${blockName(b)}: its answer doesn't match its schema: asked once more`, text)
    touch()
  } catch (e) {
    leave(r, b, 'error', `its answer doesn't match its schema (${clip(errors[0], 80)}), and it can't be asked again: ${(e as Error).message}`)
  }
}
// what a request gave into the run's variables, a schema's fields from an earlier visit gone first ({}: it gave none)
function keepVars(r: FlowRun, b: Block, vars: Record<string, string>) {
  if (b.schema) for (const k of Object.keys(r.vars)) if (k.startsWith(`steps.${b.id}.json.`)) delete r.vars[k]
  for (const [k, v] of Object.entries({ ...noFields(b), ...vars })) r.vars[k] = scrub(r, v) // a webhook's response, a model's answer
}

// its agent asks (a permission prompt, a question with a menu): the run waits too, with the agent's choices as its
// buttons and Stop the run last. Core posts the tab's notification: the run posts none of its own
turnWaits.add((tab: Tab, o: { question: string; options: { n: number; label: string }[] }) => {
  if (parEnds.has(tab.id)) return void setImmediate(freed) // a parallel's agent: its ask in its tab; every one asking frees the slot (parAsks)
  for (const r of runs()) {
    const w = r.wait
    if (!live(r) || !(w?.kind === 'agent' || (w?.kind === 'stuck' && w.tab)) || w.tab !== tab.id) continue // a stalled one too: it asks now
    if (w.kind === 'agent' && w.queued !== undefined && tab.queue?.includes(w.queued)) continue // your turn asks, before ours: in its tab
    const b = blockOf(r, r.cur)!
    const question = o.question.trim() || `${tab.name} asks something`
    Object.assign(r, { status: 'waiting' as FlowStatus, wait: { kind: 'agent-ask', tab: tab.id, question, options: [...o.options.map(x => x.label), 'Stop the run'], ns: o.options.map(x => x.n), used: w.kind === 'agent' ? usedOf(w, Date.now()) : (w.used ?? 0) } })
    say(r, `${blockName(b)}: ${tab.name} asks: ${clip(question, 120)}`, o.options.map(x => `${x.n}. ${x.label}`).join('\n'))
    touch()
    toBot(r, 'its agent asks the user', question)
  }
})

// ---------- run blocks: a shell command in the run's folder, its exit code

function command(r: FlowRun, b: Block) {
  const ws = wsOf(r)
  if (!ws || ws.archived) throw new Error('its workspace is gone')
  if (settingUp(ws)) return later(r, b, command)
  if (hostFirst(r, b, ws, () => command(r, b))) return
  kill0(r) // never two at once
  const { cmd, env: vals } = shellFill(b.cmd ?? '', varsOf(r)) // every value an env reference: an answer, a PR's title, never shell
  const child = spawnIn(r, ws, cmd, vals)
  procs.set(r.id, child)
  let out = ''
  cmdBegan(r, b, child, cmd, ws.host, () => linesOf(r, out).at(-1) ?? '')
  let std = '' // W42: what it printed on stdout alone
  const take = (d: string) => (out = (out + d).slice(-64000))
  child.stdout!.setEncoding('utf8').on('data', d => (take(d), (std = (std + d).slice(-64000))))
  child.stderr!.setEncoding('utf8').on('data', take)
  const min = b.timeout ?? RUN_TIMEOUT
  let late = false
  const timer = setTimeout(() => ((late = true), kill(child)), min * MIN_MS)
  child.on('error', e => (out += `\n${e.message}`))
  child.on('close', (code, signal) => {
    clearTimeout(timer)
    if (procs.get(r.id) !== child) return // stopped, or run again
    procs.delete(r.id), cmdOver(r, b.id)
    const lines = linesOf(r, out)
    r.vars[`steps.${b.id}.output`] = lines.slice(-OUTPUT_LINES).join('\n')
    r.vars[`steps.${b.id}.code`] = String(code ?? -1)
    if (b.out?.length) outs(r, b, (b.outFrom ? linesOf(r, std) : lines).join('\n'))
    if (lines.join('').trim()) say(r, `${blockName(b)}: its output`, lines.slice(-OUTPUT_LINES).join('\n'))
    leave(r, b, late || code !== 0 ? 'fail' : 'ok', late ? `stopped after ${min} min` : signal ? `killed (${signal})` : `exit ${code}${code ? `: ${clip(lines.at(-1) ?? '', 80)}` : ''}`)
  })
  r.wait = { kind: 'run' }
  say(r, `${blockName(b)}: ${clip(cmd, 120)}`)
  touch()
}
// an SSH host's workspace whose connection is down: made first (hostUp, once), then f; one that can't be made: the run
// waits on Try again or Stop the run (stuck), its reason said
function hostFirst(r: FlowRun, b: Block, ws: Workspace, f: () => void) {
  if (!ws.host || hostLive.has(ws.host)) return false
  r.wait = { kind: 'run' }
  say(r, `${blockName(b)}: connecting to ${ws.host}`)
  touch()
  void hostUp(ws.host).then(() => '', e => (e as Error).message).then(why => {
    if (!live(r) || r.cur !== b.id || r.wait?.kind !== 'run') return // stopped, or moved on meanwhile
    try {
      if (!why && hostLive.has(ws.host!)) return f()
    } catch (e) {
      why = (e as Error).message
    }
    stuck(r, b, `${blockName(b)}: ${ws.host} isn't reachable${why ? ` (${why})` : ''}: Try again once it is`)
  })
  return true
}
// its output's lines: colors and \r out (a host's PGID_LINE too), what Laki's env gave it masked (W3)
const linesOf = (r: FlowRun, out: string) => scrub(r, out.replace(PGID_LINE, '$1').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\r/g, '').trimEnd()).split('\n')

// W50: a webhook's idempotency-key, so its receiver knows a request it has seen: the same for its tries, a restart and
// your Try again, new each time the run comes to the block anew (r.nth: never reset, as visits is by a call or Give it
// more; in a for-each, the item's). A hash: no name of yours in it. par: the parallel block a child is of
function orderKey(r: FlowRun, b: Block, par = b) {
  const host = hostOf(r, b.id)
  return createHash('sha256').update([r.id, b.id, r.nth?.[par.id] ?? r.visits[par.id] ?? 1, host ? r.each?.[host.id]?.at ?? 0 : ''].join('\n')).digest('hex').slice(0, 32)
}

// a parallel block: its children at once (but those done this visit: a restart's), each its own command, request or
// agent's turn under the run's one stop (calls'), its own log lines and steps.<child>.*, what it costs the run's. join
// all: ok once every one is, fail at the first that fails; any: ok at the first that is, fail when all failed. The rest
// are stopped (an agent: Esc)
async function parallel(r: FlowRun, b: Block, vars: Record<string, string>) {
  const ws = wsOf(r)
  const kids = b.children ?? []
  const back = r.resumed?.block === b.id ? r.resumed.chats : undefined // W4: a restart's: its agents' chats then (kept through a later())
  if (kids.some(c => c.kind === 'run' || c.kind === 'agent')) {
    if (!ws || ws.archived) throw new Error('its workspace is gone')
    if (settingUp(ws)) return later(r, b, (r, b) => void parallel(r, b, varsOf(r)))
    if (kids.some(c => c.kind === 'run') && hostFirst(r, b, ws, () => void parallel(r, b, varsOf(r)))) return
  }
  r.resumed = undefined
  kill0(r)
  const ctl = new AbortController()
  calls.set(r.id, ctl)
  r.wait = { kind: 'run' }
  const done = ((r.par ??= {})[b.id] ??= {})
  const any = b.join === 'any'
  const mine = () => calls.get(r.id) === ctl && live(r) && r.cur === b.id
  const end = (exit: string, why: string) => {
    if (!mine()) return
    calls.delete(r.id)
    ctl.abort() // the rest
    leave(r, b, exit, why)
  }
  const all = () => kids.every(c => done[c.id]) && end(any ? 'fail' : 'ok', any ? 'every one failed' : 'every one ok')
  const left = kids.filter(c => !done[c.id])
  say(r, `${blockName(b)}: ${left.map(blockName).join(', ')} at once${left.length < kids.length ? ` (${kids.length - left.length} done before)` : ''}`)
  touch()
  if (!left.length) return void all()
  for (const c of left)
    void (async () => {
      const sp: Span = { block: c.id, parent: b.id, start: Date.now() } // its own time, beside the others'
      ;(r.spans ??= []).push(sp)
      const min = c.timeout ?? (c.kind === 'run' ? RUN_TIMEOUT : c.kind === 'agent' ? AGENT_TIMEOUT : CALL_TIMEOUT)
      await dayKid(r, c, ctl.signal, line => say(r, `  ${blockName(c)}: ${line}`)).catch(() => {}); const signal = c.kind === 'agent' && !c.consult ? ctl.signal : abortAfter(min * MIN_MS, ctl.signal) // an agent's clock is its own (agentSend: a usage limit's wait isn't its time)
      const log = (line: string, detail?: string) => mine() && say(r, `  ${line}`, detail)
      let got: Got
      try {
        const hook = c.kind === 'webhook' ? hookSend(c, outVars(r, vars), envOf(ws), ws?.path, outVars(r, runBody(r)), orderKey(r, c, b)) : undefined
        const send = hook ?? (c.kind === 'run' ? cmdSend(r, c, ws!, vars, min) : c.kind === 'bot' ? botSend(r, c, vars) : c.consult ? consultSend(r, c, ws!, vars, min) : c.kind === 'agent' ? agentSend(r, b, c, ws!, vars, min, back && c.id in back ? back[c.id] : undefined) : llmSend(c, outVars(r, vars), `${r.flow.name} · ${blockName(c)}`, (t, v) => dataFill(r, t, v)))
        got = hook && r.dry ? { exit: 'ok', why: hook.dry, vars: {} } : await send(signal, log, ctl.signal)
      } catch (e) {
        got = { exit: c.kind === 'run' ? 'fail' : 'error', why: why(e, min), vars: {} }
      }
      if (got.cost) r.cost = (r.cost ?? 0) + got.cost // spent, even when it was stopped meanwhile
      if (got.guess) r.costGuess = (r.costGuess ?? 0) + got.guess
      spanEnd(r, sp, Date.now(), got.cost ?? 0)
      if (!mine()) return
      keepVars(r, c, got.vars)
      if (c.out?.length && got.text !== undefined) outs(r, c, scrub(r, got.text))
      const ok = !BAD_EXITS.includes(got.exit)
      done[c.id] = got.exit
      say(r, `  ${blockName(c)} → ${got.exit}: ${got.why}`)
      touch()
      if (any ? ok : !ok) return end(any ? 'ok' : 'fail', `${blockName(c)} ${ok ? 'first' : 'failed'}: ${clip(got.why, 80)}`)
      all()
    })()
}
// a parallel block's agent: a tab of its own in the run's workspace (session: always new), its prompt as an agent block's
// (its text fenced as data where it's from outside, out: and json: asked), its turn's end its answer and out:, its chat's
// cost the run's. Stopped (the run's stop or budget, its timeout, the first ok under join any): Esc. Its ask stays in its tab
// (Needs you); while every agent of the block asks, the run frees its at once: slot (parAsks).
// W4: its tab is in the run's record (r.parAt), so a restart goes on in it as an agent block does: the chat that has the
// prompt is told to finish (RESUMED), a new chat in that tab gets the prompt again, only a tab that's gone is made anew
// (chat: its chat as Laki came back; undefined: no restart). At its usage limit it waits in its tab: core types continue
// as the limit resets (watchLimits), that turn's end is its answer, and its timeout starts over from the reset
const parEnds = new Map<string, (o: { last?: string; limit?: number; failed: boolean }) => void>() // by tab
const parLimit = new Set<string>() // its agents waiting out a usage limit, by tab (until its tab runs again)
const parLimited = (t: string) => parLimit.has(t) && tabStatus(t) !== 'running'
// every agent of it at work asks or waits out its limit: the run's at once: slot is free (slotted); all at a limit: its
// working time stands still too (sample), as a run paused at an agent block's limit. ponytail: a command or an AI call of
// the same block still at work isn't counted meanwhile
const parAsks = (r: FlowRun) => (s => !!s?.size && [...s].every(t => tabStatus(t) === 'waiting' || parLimited(t)))(parTabs.get(r.id))
const parLimits = (r: FlowRun) => (s => !!s?.size && [...s].every(parLimited))(parTabs.get(r.id))
let closing = false // the daemon stops: its agents' tabs are left as they are, for the restart (flowStopAll)
// Esc to a tab once it's drawn (a stop right as it started: its first keys would be lost), 10 s at most
const escDrawn = (r: FlowRun, id: string, why: string, n = 0): void => void (drawing(id) && n < 40 ? setTimeout(() => escDrawn(r, id, why, n + 1), 250) : ['running', 'waiting'].includes(tabStatus(id) ?? '') && flowEsc(r, id, why))
function agentSend(r: FlowRun, par: Block, b: Block, ws: Workspace, vars: Record<string, string>, min: number, chat?: string | null): Send {
  return (signal, say) =>
    new Promise(ok => {
      if (signal.aborted) return ok({ exit: 'error', why: 'stopped', vars: {} })
      const preset = b.agent || 'claude'
      const ag = agentOf(preset)
      if (ag === 'command') return ok({ exit: 'error', why: `${preset} is a command, not an agent: it doesn't say when it's done`, vars: {} })
      const prompt = [dataFill(r, b.text ?? '', vars), answerAsk(b)].filter(Boolean).join('\n\n')
      const perm = permOf(r.flow, b, ag)
      const at = ((r.parAt ??= {})[par.id] ??= {})
      const same = chat !== undefined ? alive(at[b.id]) : undefined // back after a restart: its own tab
      const finish = !!same && !!chat && same.resumeId === chat // and the chat that has the prompt: a short line, no new turn
      if (!finish && r.turns >= (r.flow.turns ?? TURNS)) return ok({ exit: 'error', why: `${r.turns} agent turns in this run`, vars: {} })
      const tab = same ?? addTab(ws.id, { preset, prompt, model: b.model, effort: b.effort, perm, fast: b.fast || undefined, subagents: b.subagents, name: blockName(b), agent: r.by, ...cause(r) })
      tab.flow = r.id
      r.tabs[b.id] = at[b.id] = tab.id
      save() // its tab in the run's record before anything else: a restart finds it
      if (!finish) r.turns++
      const mine = (parTabs.get(r.id) ?? parTabs.set(r.id, new Set()).get(r.id)!).add(tab.id)
      let over = false // stopped as its turn ended: once
      let sent = !same // its text typed in or queued: a turn's end before that isn't ours
      let queued: string | undefined // ours, while it waits in the tab's queue (a busy tab, a spend cap)
      let clock: ReturnType<typeof setTimeout> | undefined
      const done = (g: Got) => {
        if (over) return
        over = true
        clearTimeout(clock)
        signal.removeEventListener('abort', stop)
        parEnds.delete(tab.id)
        parLimit.delete(tab.id)
        unqueue(tab.id, queued) // ended before ours was typed: never, now
        mine.delete(tab.id)
        if (!mine.size) parTabs.delete(r.id)
        if (at[b.id] === tab.id) delete at[b.id]
        ok({ ...g, ...chatSpent(tab.id) })
      }
      const late = (): void => void (riskGate.held?.(tab.id) ? wind(5000) : (escDrawn(r, tab.id, `no answer after ${min} min`), done({ exit: 'error', why: `no answer after ${min} min`, vars: {} }))) // held (Risk Hold): your time, not its
      const wind = (ms: number, f = late) => (clearTimeout(clock), (clock = setTimeout(f, Math.min(ms, 2 ** 31 - 1))), clock.unref()) // setTimeout's most: past it, it would fire at once
      // its clock starts as its prompt is typed in: while that waits in its tab's queue (behind your turn, over a spend
      // cap), looked at again every 5 s
      const go = (): void => void (queued !== undefined && tabOf(tab.id)?.queue?.includes(queued) ? wind(5000, go) : wind(min * 60000))
      wind(min * 60000)
      const stop = () => {
        if (closing) return // Laki stops, the run doesn't: its tab and r.parAt stay for the restart
        escDrawn(r, tab.id, 'the run or its block was stopped')
        done({ exit: 'error', why: 'stopped', vars: {} })
      }
      signal.addEventListener('abort', stop, { once: true })
      if (same) {
        const text = finish ? RESUMED : prompt
        const type = () => {
          if (over) return
          if (drawing(tab.id)) return void setTimeout(type, 250) // it takes typing once it's drawn
          try {
            if (send(tab.id, text).queued) queued = text
          } catch (e) {
            return done({ exit: 'error', why: (e as Error).message, vars: {} })
          }
          sent = true
          go()
          say(finish ? `${blockName(b)}: its chat resumed in ${tab.name}: told to finish the step${queued ? ' (queued: it was busy)' : ''}` : `${blockName(b)}: a new chat in ${tab.name} after the restart: the whole prompt again`, text)
        }
        type()
      } else {
        if (chat !== undefined) say(`${blockName(b)}: its tab is gone after the restart: a new one`)
        const mode = permWords(perm ?? profileOf(preset)?.perm, b.fast || profileOf(preset)?.fast, ag)
        if ((capOver(ws.id) || netHolds(tab)) && tab.queue?.includes(prompt)) queued = prompt // R8: not promptTyped's own moment in the queue; R373: or this Mac offline
        say(`${blockName(b)}: a new ${preset} tab, ${tab.name}${mode ? ` (${mode})` : ''}${queued ? ` (its prompt waits: ${capOver(ws.id) ? 'over the spend cap' : 'this Mac is offline'})` : ''}`, prompt)
        go()
      }
      let ending = false // its end taken: done once core's deliver is past
      let fixing = false // X22: asked once more
      parEnds.set(tab.id, o => {
        if (over || ending) return
        const t = alive(tab.id)
        if (t && (!sent || (queued !== undefined && t.queue?.includes(queued)))) return // a turn before ours (yours, a resumed chat's recap)
        queued = undefined
        if (o.limit && t) {
          say(`${tab.name} hit its usage limit: it waits in its tab until ${new Date(o.limit).toTimeString().slice(0, 5)}, then goes on`)
          parLimit.add(tab.id)
          freed() // every one waiting: the run's slot is free
          return wind(Math.max(0, o.limit - Date.now()) + min * 60000) // its wait isn't its working time
        }
        parLimit.delete(tab.id)
        ending = true
        const a = agentAnswer(b, o, x => scrub(r, x))
        if (o.last) say(`${tab.name} answered`, String(o.last))
        if (a.errors.length && !o.limit && !fixing)
          return void setTimeout(() => {
            if (over) return
            const text = schemaAgain(a.errors)
            try {
              queued = send(tab.id, text).queued ? text : undefined
            } catch (e) {
              return done({ exit: 'error', why: (e as Error).message, vars: {} })
            }
            ;[fixing, ending] = [true, false]
            r.turns++
            say(`${blockName(b)}: its answer doesn't match its schema: asked once more`, text)
            go()
          }, AFTER_TURN)
        const no = o.limit ? `${tab.name} hit its usage limit, and its tab is gone` : o.failed ? `${tab.name} failed: ${clip(o.last ?? '')}` : a.errors.length ? unmatched(b, a.errors, say) : ''
        // on after core's deliver (800 ms), as an agent block's turn
        setTimeout(() => done({ exit: no ? 'error' : 'next', why: no || (o.last ? `${tab.name}: “${clip(o.last, 80)}”` : `${tab.name} is done`), vars: a.vars, text: scrub(r, String(o.last ?? '')) }), AFTER_TURN)
      })
    })
}
// a parallel block's command: a process of its own (its group stopped with the signal), its output and code as a run block's
function cmdSend(r: FlowRun, b: Block, ws: Workspace, vars: Record<string, string>, min: number): Send {
  const { cmd, env } = shellFill(b.cmd ?? '', vars)
  return (signal, say) =>
    new Promise(ok => {
      say(`${blockName(b)}: ${clip(cmd, 120)}`)
      if (signal.aborted) return ok({ exit: 'fail', why: 'stopped', vars: {} })
      const child = spawnIn(r, ws, cmd, env)
      let out = ''
      const mark = cmdBegan(r, b, child, cmd, ws.host, () => linesOf(r, out).at(-1) ?? '')
      let std = '' // W42
      const take = (d: string) => (out = (out + d).slice(-64000))
      child.stdout!.setEncoding('utf8').on('data', d => (take(d), (std = (std + d).slice(-64000))))
      child.stderr!.setEncoding('utf8').on('data', take)
      const stop = () => kill(child)
      signal.addEventListener('abort', stop, { once: true })
      child.on('error', e => (out += `\n${e.message}`))
      child.on('close', (code, sig) => {
        signal.removeEventListener('abort', stop), cmdOver(r, b.id, mark)
        const lines = linesOf(r, out)
        const tail = lines.slice(-OUTPUT_LINES).join('\n')
        if (tail.trim()) say(`${blockName(b)}: its output`, tail)
        const late = (signal.reason as Error | undefined)?.name === 'TimeoutError'
        ok({ exit: late || code !== 0 ? 'fail' : 'ok', why: late ? `stopped after ${min} min` : sig ? `killed (${sig})` : `exit ${code}${code ? `: ${clip(lines.at(-1) ?? '', 80)}` : ''}`, vars: { [`steps.${b.id}.output`]: tail, [`steps.${b.id}.code`]: String(code ?? -1) }, text: (b.outFrom ? linesOf(r, std) : lines).join('\n') })
      })
    })
}

// a for-each block (shared/workflow.ts EACH_*): its list filled (a JSON list, or a line each), cut to its max; its body
// runs once per item in order, the item as {{<as>}} (an object's fields too), outside text (outsideVar: fenced for an
// agent or a model, env for a command). r.each keeps where it is, so a restart goes on at that item; each body block's
// entry is an enter (Pause after this block, the budget, the turns are checked between them and between items)
function eachList(b: Block, vars: Record<string, string>) {
  const all = itemsOf(fill(b.items ?? '', vars))
  const cap = Math.min(b.limit ?? EACH_MAX, EACH_CAP)
  return { items: all.slice(0, cap), all: all.length, cap }
}
function eachIn(r: FlowRun, b: Block, vars: Record<string, string>) {
  const { items, all, cap } = eachList(b, vars)
  for (const k of Object.keys(r.vars)) if (k.startsWith(`steps.${b.id}.`)) delete r.vars[k] // an earlier visit's
  ;(r.each ??= {})[b.id] = { items, at: 0, failed: 0 }
  r.vars[`steps.${b.id}.count`] = '0'
  r.vars[`steps.${b.id}.failed`] = '0'
  if (all > cap) say(r, `${blockName(b)}: ${all} items, the first ${cap} run (max: ${cap})`)
  if (!items.length || !b.children?.length) return leave(r, b, 'ok', 'no items')
  say(r, `${blockName(b)}: ${items.length} item${items.length === 1 ? '' : 's'}`)
  eachItem(r, b)
}
// the item it's on: its variables (the last item's fields gone), then its body's first block
function eachItem(r: FlowRun, b: Block) {
  const e = r.each![b.id]
  const as = b.as || 'item'
  const kids = (b.children ?? []).map(c => `steps.${c.id}.`) // and its body's from the last item: one that fails without an answer isn't the last one's
  for (const k of Object.keys(r.vars)) if (k === as || k.startsWith(`${as}.`) || kids.some(p => k.startsWith(p))) delete r.vars[k]
  Object.assign(r.vars, itemVars(as, e.items[e.at]))
  say(r, `${blockName(b)}: item ${e.at + 1} of ${e.items.length}`, e.items[e.at])
  touch()
  enter(r, b.children![0])
}
// a body block left: the next one, else this item is done (its outputs as steps.<id>.items[n].*): the next item, else
// the block's ok. A bad exit (its tries again over) fails the block there, unless continue: yes
function eachStep(r: FlowRun, b: Block, kid: Block, exit: string, why: string) {
  const e = r.each?.[b.id]
  if (!e) return stuck(r, kid, `${blockName(b)}: its items are gone (it started again elsewhere)`)
  const kids = b.children ?? []
  const i = kids.findIndex(k => k.id === kid.id)
  const bad = BAD_EXITS.includes(exit)
  if (!bad && i + 1 < kids.length) return enter(r, kids[i + 1])
  const n = `steps.${b.id}.items[${e.at}]`
  // a call's names: its workflow's blocks' (back copied them under it)
  const outOf = (x: Block) => (x.kind === 'call' ? (r.inner ?? []).filter(y => scopeOf(y.id) === x.id).flatMap(y => [y, ...(y.children ?? [])]).flatMap(y => y.out ?? []) : (x.out ?? []))
  for (const x of kids.slice(0, i + 1)) for (const name of outOf(x)) if (r.vars[`steps.${x.id}.${name}`] !== undefined) r.vars[`${n}.${name}`] = r.vars[`steps.${x.id}.${name}`]
  const last = r.vars[`steps.${kid.id}.answer`] ?? r.vars[`steps.${kid.id}.output`]
  if (last !== undefined) r.vars[`${n}.output`] = last
  Object.assign(r.vars, jsonOf(r.vars, kids.slice(0, i + 1), n)) // W11: before eachItem clears it. ponytail: each item's answer is kept as output, json and its fields: the answers' own caps bound it
  if (bad) e.failed++
  r.vars[`steps.${b.id}.count`] = String(e.at + 1)
  r.vars[`steps.${b.id}.failed`] = String(e.failed)
  r.cur = b.id // its leave, or its next item's first block
  const as = b.as || 'item'
  const done = (exit: string, words: string) => {
    for (const k of Object.keys(r.vars)) if (k === as || k.startsWith(`${as}.`)) delete r.vars[k]
    leave(r, b, exit, words)
  }
  if (bad && !b.goOn) return done('fail', `item ${e.at + 1} of ${e.items.length}: ${blockName(kid)}: ${why}`)
  if (++e.at < e.items.length) return eachItem(r, b)
  done('ok', `${e.items.length} item${e.items.length === 1 ? '' : 's'}${e.failed ? `, ${e.failed} failed (continue: yes)` : ''}`)
}

// a call block: its workflow's blocks (inlined as the run started) from their start, afresh: their visits, variables
// and children's from an earlier visit go; its task and with:'s values filled from here (outside text fenced: dataFill)
function callIn(r: FlowRun, b: Block, vars: Record<string, string>) {
  const c = r.calls?.[b.id]
  const start = r.inner?.find(x => scopeOf(x.id) === b.id && x.kind === 'start')
  if (!c || !start) throw new Error(`${b.workflow}: not found as the run started`)
  for (const k of Object.keys(r.visits)) if (k.startsWith(`${b.id}/`)) delete r.visits[k]
  for (const k of Object.keys(r.vars)) if (k.startsWith(`steps.${b.id}/`) || k.startsWith(`steps.${b.id}.`)) delete r.vars[k]
  for (const k of Object.keys(r.par ?? {})) if (k.startsWith(`${b.id}/`)) delete r.par![k]
  for (const k of Object.keys(r.parAt ?? {})) if (k.startsWith(`${b.id}/`)) delete r.parAt![k]
  const w = Object.fromEntries(Object.entries(b.with ?? {}).map(([k, v]) => [k, dataFill(r, v, vars).trim()]))
  const isInput = (k: string) => !!c.inputs?.some(i => i.name === k)
  const inputs = inputVals(c.inputs, Object.fromEntries(Object.entries(w).filter(([k]) => isInput(k))))
  Object.assign(c, { task: w.task ?? '', given: { ...Object.fromEntries(Object.entries(w).filter(([k]) => k !== 'task' && !isInput(k)).map(([k, v]) => [`vars.${k}`, v])), ...inputs } })
  say(r, `${blockName(b)}: runs ${c.name}${c.task ? `: ${clip(c.task, 80)}` : ''}`)
  touch()
  enter(r, start)
}
// a called workflow's end (or a way of it that leads nowhere): back at its call block, ok or fail; what its blocks
// named with out: as the call's steps.<id>.<name>, the end's words its output
function back(r: FlowRun, b: Block, exit: 'ok' | 'fail', words: string) {
  spanClose(r, b.id) // a called end's (it doesn't leave)
  const p = scopeOf(b.id)!
  const call = blockOf(r, p)
  if (!call) return stuck(r, b, `${blockName(b)}: its call block is gone`)
  const mine = (r.inner ?? []).filter(y => scopeOf(y.id) === p).flatMap(y => [y, ...(y.children ?? [])])
  for (const x of mine)
    for (const n of x.out ?? []) if (r.vars[`steps.${x.id}.${n}`] !== undefined) r.vars[`steps.${p}.${n}`] = r.vars[`steps.${x.id}.${n}`]
  Object.assign(r.vars, jsonOf(r.vars, mine, `steps.${p}`, r.decisions)) // W11: the one that left last
  r.vars[`steps.${p}.output`] = words
  if (b.kind === 'end') decide(r, b, exit, words)
  r.cur = p
  leave(r, call, exit, `${r.calls?.[p]?.name ?? 'its workflow'} ${exit === 'ok' ? 'is done' : b.result ?? 'failed'}: ${clip(words, 80)}`, false, exit === 'fail' && words.trim() !== clip(words, 80) ? words : undefined) // W21: an 80-character label, its failure whole in the log
}

// out: its names' values as {{steps.<id>.<name>}}, from its result (an answer's JSON, a command's, a response's)
function outs(r: FlowRun, b: Block, text: string) {
  const { vars, missing } = outsOf(text, b.out!)
  for (const [k, v] of Object.entries(vars)) r.vars[`steps.${b.id}.${k}`] = String(v).slice(0, ANSWER_MAX) // its start: a list's JSON stays whole up to there
  if (missing.length) say(r, `${blockName(b)}: no ${missing.join(', ')} in what it gave (empty)`)
}

// ---------- AI call, AI decision and webhook blocks: one request each (a webhook's tried again on a 429 or a 5xx),
// stopped with the run (kill0). The same requests go alone as the inspector's Test (flowTest). Each kind's *Send checks
// the block first (what's wrong throws: the run asks you), then gives what sends it

// a request under way for this run: its signal (the block's timeout, or a stop), and whether it still counts
function request(r: FlowRun, b: Block) {
  kill0(r)
  const ctl = new AbortController()
  calls.set(r.id, ctl)
  const min = b.timeout ?? (b.kind === 'agent' ? AGENT_TIMEOUT : CALL_TIMEOUT)
  r.wait = { kind: 'run' }
  touch()
  return { signal: abortAfter(min * MIN_MS, ctl.signal), stop: ctl.signal, mine: () => calls.get(r.id) === ctl && (calls.delete(r.id), true), min }
}
async function sent(r: FlowRun, b: Block, send: Send) {
  const q = request(r, b)
  try {
    const got = await send(q.signal, (line, detail) => say(r, line, detail), q.stop)
    if (got.cost) r.cost = (r.cost ?? 0) + got.cost // spent, even when the run stopped meanwhile
    if (!q.mine()) return
    keepVars(r, b, got.vars)
    if (b.out?.length && got.text !== undefined) outs(r, b, scrub(r, got.text))
    if (got.unsure?.length) return unsure(r, b, got.unsure)
    leave(r, b, got.exit, got.why)
  } catch (e) {
    if (q.mine()) leave(r, b, 'error', why(e, q.min))
  }
}

// W9: a Bot block: its ask (the run's values in it fenced as data: dataFill) to the bot in its chat as the workflow's
// request (never the user's word), after its other turns (bots.ts botRun); its turn's answer is the block's, its cost the
// run's too. Off, paused, gone, past its spend a day: the block's error. W10: a timeout or a stop ends its turn too (one
// still waiting never starts)
function botSend(r: FlowRun, b: Block, vars: Record<string, string>): Send {
  const text = [dataFill(r, b.text ?? '', vars), !b.schema && b.out?.length && outAsk(b.out)].filter(Boolean).join('\n\n')
  return async (signal, say, stop = signal) => {
    const ref = (b.bot ?? '').trim().toLowerCase()
    const bot = state.bots?.find(x => x.id === ref || x.name.toLowerCase() === ref)
    if (!bot) throw new Error(`no bot ${b.bot ?? ''}: it was deleted or renamed`)
    botMay(bot)
    if (botsPaused()) throw new Error('bots are paused: Resume on the Bots page')
    say(`${blockName(b)}: asks ${bot.name}`, text); const { began, ...clock } = dayClock((b.timeout ?? CALL_TIMEOUT) * MIN_MS, stop); signal = clock.signal
    const call = async (text: string) => {
      const a = await botRun(bot.id, text, began, { origin: `the workflow ${JSON.stringify(r.flow.name)}'s request`, signal })
      let answer = (a.text ?? '').trim(); if (a.capped) throw ((r.cost = (r.cost ?? 0) + (a.cost ?? 0)), new Error(`${bot.name} stopped before it was done: its $${a.capped.cap} a ${a.capped.why} is spent`)) // A332: half of it is no answer
      if (a.against) say(`${bot.name}: ${againstSaid(a)}`, answer)
      if (a.asks) {
        // W61: it asks you: the block waits for your pick in its chat, however long, then for its answer to that
        say(`${bot.name} asks you, in its chat`, a.asks.text)
        answer = (await botPicked(a.asks, stop)).trim()
        signal = abortAfter((b.timeout ?? CALL_TIMEOUT) * MIN_MS, stop)
      }
      say(`${bot.name} answered${a.cost ? ` ($${a.cost.toFixed(4)})` : ''}`, answer)
      return { text: answer, cost: a.cost }
    }
    // X22: the second ask says which answer it's about: another's turn may have come between in its chat
    let was = ''
    if (b.schema) return typedSend(b, text, false, async t => (a => ((was = a.text), a))(await call(was ? `About your answer to this workflow that began “${clip(was.replace(/\s+/g, ' '), 120)}”: ${t}` : t)), say, e => why(e, b.timeout ?? CALL_TIMEOUT))
    const a = await call(text)
    const answer = a.text
    return { exit: 'ok', why: `${bot.name}: “${clip(answer, 80)}”`, vars: { [`steps.${b.id}.answer`]: answer.slice(-ANSWER_MAX) }, text: answer, cost: a.cost }
  }
}

// W35: an agent block's consult: one question to that agent in the run's folder, read only, no tab and no turn of the
// run's (consult.ts tabConsult, kept in the workspace's Consultations); its answer as a turn's, its cost the run's. A
// stop or its timeout ends its process
function consulted(r: FlowRun, b: Block): void | Promise<void> {
  const ws = wsOf(r)
  if (!ws || ws.archived) throw new Error('its workspace is gone')
  if (settingUp(ws)) return later(r, b, consulted)
  return sent(r, b, consultSend(r, b, ws, varsOf(r), b.timeout ?? AGENT_TIMEOUT))
}
function consultSend(r: FlowRun, b: Block, ws: Workspace, vars: Record<string, string>, min: number): Send {
  const preset = b.agent || 'claude'
  const prompt = [dataFill(r, b.text ?? '', vars), !b.schema && answerAsk(b)].filter(Boolean).join('\n\n')
  return async (signal, say) => {
    say(`${blockName(b)}: consults ${preset}`, prompt)
    const call = async (text: string) => {
      const a = await tabConsult({ ws: ws.id, preset, model: b.model, effort: b.effort, prompt: text, signal })
      say(`${preset} answered${a.cost ? ` ($${a.cost.toFixed(4)})` : ''}`, a.answer)
      return { text: a.answer, cost: a.cost }
    }
    if (b.schema) return (g => ({ ...g, exit: g.exit === 'ok' ? 'next' : g.exit }))(await typedSend(b, prompt, true, call, say, e => why(e, min)))
    const { text, cost } = await call(prompt)
    const a = agentAnswer(b, { last: text, failed: false }, x => scrub(r, x))
    if (a.noJson) say(`${blockName(b)}: no JSON in its answer (its words kept)`)
    return { exit: 'next', why: `${preset}: “${clip(text, 80)}”`, vars: a.vars, text, cost }
  }
}

// a decision's way out: its route question's answer (yes, an option, a level's number), else ok
const routeOf = (r: FlowRun, b: Block) => (b.route ? r.vars[`steps.${b.id}.${b.route}`] || 'ok' : 'ok')
// what a decision isn't sure of, one question at a time: the options are the answers it could be, yours is kept
function unsure(r: FlowRun, b: Block, names: string[]) {
  const [key, ...rest] = names
  const q = b.qs?.find(x => x.name === key)
  if (!q) return leave(r, b, routeOf(r, b), 'decided')
  let a: { noul?: unknown; probabilities?: Record<string, unknown> } = {}
  try {
    a = JSON.parse(r.vars[`steps.${b.id}.answers`] ?? '{}')[key] ?? {}
  } catch {}
  const options = q.type === 'yes/no' ? ['yes', 'no'] : q.type === 'choice' ? q.opts.map(o => o.label) : q.opts.map((o, i) => `${i}: ${clip(o.text, 40)}`)
  const odds = q.type === 'yes/no' ? `yes ${Math.round(Number(a.noul) * 100)}%` : Object.entries(a.probabilities ?? {}).map(([k, p]) => `${q.type === 'score' ? (q.opts[Number(k)]?.text ?? k) : k} ${Math.round(Number(p) * 100)}%`).join(', ')
  Object.assign(r, { status: 'waiting' as FlowStatus, wait: { kind: 'decide', question: `${blockName(b)}: ${q.ask}`, show: `The model isn't sure${odds ? `: ${odds}` : ''}. Your answer is ${q.name}'s.`, options, key, rest } })
  say(r, `asks you: ${q.ask}`, odds)
  touch()
  freed()
  broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'waiting', name: r.flow.name, text: q.ask })
  flowAsk({ id: r.id, name: r.flow.name, ws: r.ws }, `${blockName(b)}: ${q.ask}`, options, r.wait && 'show' in r.wait ? r.wait.show : undefined)
  toBot(r, 'asks the user', q.ask)
}

const envOf = (ws?: Workspace) => ({ ...state.settings?.env, ...(ws && projectConfig(ws).env) }) as Record<string, string>
// W3: every value Laki itself puts in a command's env (Settings', the project's, a preset's; 8+ characters) masked in
// what a run keeps, logs and passes on (an AI call's prompt and an AI decision's, a webhook's body and URL, Ship's
// prompt: outVars), as it is and as it's commonly carried: base64 (unpadded; URL-safe too), URL-encoded, hex; each with
// whitespace allowed between its characters (split over lines, wrapped), the longest first. The command still gets
// them, and a webhook's {{env.NAME}} sends them: that's its purpose.
// ponytail: these encodings of the whole value only: a part of one, another encoding (gzip, base32, a cipher) or base64
// of more than it at an offset not a multiple of 3 gets through as it is
function scrub(r: FlowRun, text: string) {
  if (!text) return text
  return valuesMasked(text, [...new Set([...Object.values(envOf(wsOf(r) ?? ({ project: r.project } as Workspace))), ...presets().flatMap(p => Object.values(p.env ?? {}))].map(String))]) // no workspace (a simulation, a queued run): its project's env
}
// what leaves Laki (a model's prompt, a webhook, Ship's prompt): every variable scrubbed again, as kept ones were
const outVars = (r: FlowRun, vars: Record<string, string>) => Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, scrub(r, v)]))
// a run's variables as a webhook's default body: the task and what the blocks gave
const runBody = (r: FlowRun) => ({ task: r.task, ...Object.fromEntries(Object.entries(r.vars).filter(([k]) => k.startsWith('steps.'))) })
// what the block before gave: its answer, else its output (an AI decision's default state)
const before = (r: FlowRun, vars: Record<string, string>) => (id => (id ? valueOf(r, vars, (p => (p && id.startsWith(`${p}/`) ? id.slice(p.length + 1) : id))(scopeOf(r.cur))) : '') || (vars.task ?? r.task))(r.decisions.at(-1)?.block)

// the inspector's Test: an AI call, an AI decision or a webhook sent once, alone, with the variables given (a project's
// env and folder, when it names one); what it says and gives back, never a run
export async function flowTest(o: { block: Block; vars?: Record<string, string>; project?: string; own?: Record<string, string> }) { // own: the workflow's variables
  on()
  const b = o.block
  if (!b || !['llm', 'decide', 'webhook'].includes(b.kind)) throw new Error('Test sends an AI call, an AI decision or a webhook')
  const proj = o.project ? findProject(o.project) : undefined
  const vars: Record<string, string> = { task: 'a test task', ...varsFill(o.own, state.settings?.flowVars), ...Object.fromEntries(Object.entries(o.vars ?? {}).map(([k, v]) => [k, String(v)])) }
  const ask = `Test · ${blockName(b)}`
  const log: string[] = []
  const t0 = Date.now()
  try {
    const send = b.kind === 'llm' ? llmSend(b, vars, ask) : b.kind === 'decide' ? decideSend(b, vars, vars.task, ask) : hookSend(b, vars, envOf(proj && ({ project: proj.id, path: proj.path } as Workspace)), proj?.path, { task: vars.task })
    const got = await send(AbortSignal.timeout((b.timeout ?? CALL_TIMEOUT) * 60000), (line, detail) => log.push(detail ? `${line}\n${detail}` : line))
    const o2 = b.out?.length && got.text !== undefined ? outsOf(got.text, b.out) : undefined
    const outVars = Object.fromEntries(Object.entries(o2?.vars ?? {}).map(([k, v]) => [`steps.${b.id}.${k}`, v]))
    return { exit: got.exit, why: got.why, vars: { ...got.vars, ...outVars }, missing: o2?.missing ?? [], unsure: got.unsure ?? [], log, ms: Date.now() - t0 }
  } catch (e) {
    return { exit: 'error', why: (e as Error).name === 'TimeoutError' ? 'no answer in time' : (e as Error).message, vars: {}, missing: [], unsure: [], log, ms: Date.now() - t0 }
  }
}

// ---------- actions, waits, asks

async function act(r: FlowRun, b: Block) {
  const ws = wsOf(r)
  if (!ws || ws.archived) throw new Error('its workspace is gone')
  const a = b.action!
  if (r.dry && OUTWARD.includes(a)) return leave(r, b, 'ok', `dry run: would ${ACTIONS[a].toLowerCase()}`)
  try {
    // a gate's hold (widgets.ts): its error way, the reasons as its output
    const held = (h: GateHeld[]) => ((r.vars[`steps.${b.id}.output`] = h.map(x => `${x.name}: ${x.why}`).join('\n')), leave(r, b, 'error', `held by ${h.map(x => x.name).join(', ')}`))
    if (a === 'ship') {
      const tab = await ship(ws.id, fill(b.text || '{{task}}', outVars(r, varsOf(r))), { by: 'workflow', agent: r.by, ...cause(r) })
      if ('held' in tab) return held(tab.held)
      // the secret check found some: its list as the output, the error way (only the user ships past it: the Ship sheet, laki ship --allow-secrets)
      if ('hooks' in tab) return (r.vars[`steps.${b.id}.output`] = tab.hooks.join('\n')), leave(r, b, 'error', `the branch changed git hooks Ship would run as you: ${tab.hooks.slice(0, 3).join(', ')} (the user ships it: the Ship sheet, laki ship --allow-hooks)`)
      if ('secrets' in tab) return (r.vars[`steps.${b.id}.output`] = tab.secrets.map(f => `${f.file}:${f.line}: ${f.kind} ${f.masked}`).join('\n')), leave(r, b, 'error', `possible secret${tab.secrets.length === 1 ? '' : 's'} in what it would commit: ${tab.secrets.slice(0, 3).map(f => `${f.file}:${f.line}`).join(', ')}${tab.secrets.length > 3 ? '…' : ''}`)
      const s = sessions.get(tab.id)!
      const then = s.onExit
      s.onExit = code => {
        then(code)
        if (sessions.get(tab.id) === s) leave(r, b, code ? 'error' : 'ok', code ? `ship exited ${code}` : 'committed, pushed, PR open') // not one shutdown killed: that one resumes
      }
      r.wait = { kind: 'run' }
      return touch()
    }
    const h = a === 'approve' || a === 'merge' ? await prAct({ ws: ws.id, act: a, by: 'workflow' }) : a === 'archive' ? await wsArchive(ws.id, { ifClean: true, by: 'workflow', agent: r.by, ...cause(r) }) : a === 'dev' ? runDev(ws.id, undefined, r.by) : undefined
    if (!['approve', 'merge', 'archive', 'dev'].includes(a)) throw new Error(`no action ${a}`)
    const no = (h as { held?: GateHeld[] } | undefined)?.held
    if (no) return held(no)
    const left = a === 'archive' ? (h as { dirty?: number; subs?: string[]; ignored?: string[] } | undefined) : undefined
    if (left?.dirty) throw new Error(`not archived: ${left.subs || left.ignored ? `${unsavedWhy(left)}, in ${ws.name ?? ws.id}` : `${left.dirty} uncommitted path${left.dirty === 1 ? '' : 's'} in ${ws.name ?? ws.id} (commit or ship first)`}`) // R1; R145: a submodule's work or an ignored file named: a commit here doesn't help those
    leave(r, b, 'ok', a === 'dev' ? 'the dev server runs' : (h as { queued?: true } | undefined)?.queued ? "in GitHub's merge queue, not merged yet" /* R231 */ : `${a}d`)
  } catch (e) {
    leave(r, b, 'error', (e as Error).message)
  }
}

// a wait block: its PR's checks, as the scans see them; a failure on a commit already reported waits for a new one.
// On a fail the end of the failed GitHub Actions logs is fetched first ({{steps.<id>.log}}, core's ciLogs, as fix CI
// sends them), one fetch per run at a time (logging): no tick reads the checks meanwhile. ponytail: up to 3 logs of 30 s
// each, so the fail way can be 90 s behind the scan
const logging = new Set<string>()
// it decides only on a scan asked for after it was entered (looked: when that scan was asked, by run): the one before
// may not have the push its block before just made, and would fail it again on the old commit (fix CI's loop)
const looked = new Map<string, number>()
const looking = new Set<string>()
function waitTick(r: FlowRun, b: Block, now: number) {
  const ws = wsOf(r)
  if (r.dry) return leave(r, b, 'pass', 'dry run: taken as passed')
  if (logging.has(r.id)) return
  const up = awake(r.at ?? now, now) > (b.timeout ?? WAIT_TIMEOUT) * 60000 // W113: not the Mac's sleep; up, one more look first at a PR last seen before it
  if ((looked.get(r.id) ?? 0) < Math.max(r.at ?? 0, up ? wokeAt(r.at ?? now) : 0)) {
    if (looking.has(r.id)) return
    looking.add(r.id)
    const asked = Math.max(now, Date.now()) // now: a test's clock may be ahead
    const done = () => (looking.delete(r.id), looked.set(r.id, asked), live(r) && r.cur === b.id && r.wait?.kind === 'wait' && r.status === 'running' && waitTick(r, b, Math.max(now, Date.now())))
    return void scanPRs().then(done, done)
  }
  const pr = ws && prOf(ws.id)
  const seen = r.vars[`steps.${b.id}.head`]
  const known = pr && (pr.checks === 'pass' || (pr.checks === 'fail' && !(pr.head && pr.head === seen)))
  if (up && !known) return leave(r, b, 'fail', `nothing after ${b.timeout ?? WAIT_TIMEOUT} min`)
  if (!pr || (pr.checks === 'fail' && pr.head && pr.head === seen)) return // the commit it failed on before: the fix's push isn't scanned yet
  if (pr.checks === 'pass' || (pr.checks === '' && now - (r.at ?? now) > 120000)) return leave(r, b, 'pass', pr.checks ? `PR #${pr.number}'s checks pass` : `PR #${pr.number} has no checks`)
  // cancelled: neither way out, on purpose. It waits for a re-run or a push, then times out: leaving by fail would send an agent to fix nothing
  if (pr.checks === 'fail') {
    const bad = (pr.list ?? []).filter(c => c.state === 'fail')
    r.vars[`steps.${b.id}.output`] = bad.map(c => `${c.name}${c.url ? ` ${c.url}` : ''}`).join('\n') || 'checks fail'
    if (pr.head) r.vars[`steps.${b.id}.head`] = pr.head
    const why = `${bad.map(c => c.name).join(', ') || 'checks'} failed on PR #${pr.number}`
    logging.add(r.id)
    // the scan's checks: url is each one's detailsUrl, an Actions job's link that jobOf reads (no gh pr checks here)
    const then = (text: string) => {
      logging.delete(r.id)
      if (!live(r) || r.cur !== b.id || r.wait?.kind !== 'wait' || r.status !== 'running') return // stopped or moved on meanwhile
      r.vars[`steps.${b.id}.log`] = scrub(r, text)
      leave(r, b, 'fail', why)
      if (!r.sim && !r.dry && (r.status as FlowStatus) !== 'failed' && !wsHidden(ws) && !mutedWs(ws)) flowPhone(r.flow.name, wsOf(r)?.name, 'sees red checks', why) // W32: once a head (seen, above); a run that ends failed on it now says so itself
    }
    void ciLogs(ws, bad.map(c => ({ name: c.name, link: c.url })), (n, e) => say(r, `${blockName(b)}: no log for ${n}: ${e.message}`)).then(
      x => then(x.logs ? x.text : ''),
      () => then(''),
    )
  }
}

function ask(r: FlowRun, kind: 'ask' | 'confirm' | 'stuck' | 'sim', question: string, show: string | undefined, options: string[], more?: { tab: string; used: number } | { until: number; fallback?: string; remindAt?: number } | { cut: string[] }) {
  Object.assign(r, { status: 'waiting' as FlowStatus, wait: { kind, question, ...(show && { show }), options, ...more } })
  say(r, `asks you: ${question}${more && 'until' in more ? ` (no answer in ${leftWords(more.until - Date.now())}: ${more.fallback})` : ''}`, show)
  touch()
  if (r.sim) return // a simulation's: its page asks, nothing notifies
  freed()
  broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'waiting', name: r.flow.name, text: question })
  flowAsk({ id: r.id, name: r.flow.name, ws: r.ws, quick: quickWait(r) }, question, options, show)
  toBot(r, 'asks the user', question)
}
// W9: a bot's own run (fromBot) tells it, a line from Laki each, its end and each question for the user (bots.ts
// botReport: Bots off, the bot off, the pause and its spend a day hold it), WAKE_MAX a run at most
function toBot(r: FlowRun, what: string, quoted?: string, end?: 'done' | 'bad') {
  const fb = r.fromBot
  if (!fb || r.sim || (fb.wakes ?? 0) >= WAKE_MAX) return
  const ws = wsOf(r)
  if (botReport(fb.id, `Workflow ${JSON.stringify(r.flow.name)}, run ${r.id}${ws ? `, in ${JSON.stringify(ws.name ?? ws.id)}` : ''}: ${what}`, quoted, fb.thread, undefined, end && { id: `run:${r.id}`, end })) fb.wakes = (fb.wakes ?? 0) + 1, save()
}
// A116: a run as a wait of its bot's looks at it (bots.ts joinHooks)
export const runPart = (id: string) => (r => r && { bot: r.fromBot?.id, name: `workflow ${JSON.stringify(r.flow.name)}`, ok: r.status === 'done', ...(!live(r) && { over: r.status }) })(runs().find(x => x.id === id))
// W8: an ask with a deadline, at each tick: its reminder once (a notification, a push with its choices when it says
// phone: yes), then past it its else, decided as no one's (you: false)
function askTick(r: FlowRun, b: Block, w: Extract<FlowWait, { kind: 'ask' | 'confirm' | 'stuck' | 'sim' }>, now: number) {
  if (!w.until || !w.fallback) return
  if (now >= w.until) {
    const n = w.options.indexOf(w.fallback)
    if (n < 0) return
    r.vars.answer = w.fallback
    Object.assign(r, { status: 'running' as FlowStatus, wait: undefined })
    return leave(r, b, w.fallback, `no answer in ${leftWords(b.deadline ? b.deadline * 60000 : w.until - (r.at ?? w.until))}: ${w.fallback}`)
  }
  if (w.remindAt === undefined || w.reminded || now < w.remindAt) return
  w.reminded = true
  const text = `${w.question} (no answer in ${leftWords(w.until - now)}: ${w.fallback})`
  say(r, `reminds you: ${text}`)
  touch()
  broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'waiting', name: r.flow.name, text })
  flowAsk({ id: r.id, name: r.flow.name, ws: r.ws, quick: quickWait(r) }, text, w.options, w.show) // W32: as its first ask went (ask's), phone: yes or not
}
function stuck(r: FlowRun, b: Block, why: string, options = ['Try again', 'Stop the run'], more?: { tab: string; used: number }) {
  if (!live(r)) return
  kill0(r)
  r.cur = b.id
  ask(r, 'stuck', why, undefined, options, more)
}

// X41: the next ask's answer, given while the agent block before it works (the bubble's Next); clear: taken back
export function flowPreAnswer(o: { id: string; n?: number; clear?: boolean }) {
  const r = flowGet(o)
  if (o.clear === true) return r.pre && (say(r, `your early answer to ${r.pre.block}: taken back`), delete r.pre, touch()), r
  const x = live(r) && r.status === 'running' && r.wait?.kind === 'agent' ? nextAsk(r) : undefined
  if (!x) throw new Error('its next question isn’t known for sure yet: answer it when it asks')
  const label = typeof o.n === 'number' ? x.options[o.n] : undefined
  if (label === undefined) throw new Error(`choice ${o.n}? 0 to ${x.options.length - 1}`)
  r.pre = { block: x.block, from: r.cur!, n: o.n!, label, q: x.question }
  say(r, `${x.block}: you answered early: ${label} (used as it asks)`)
  touch()
  return r
}
export async function flowAnswer(o: { id: string; n: number; text?: string; q?: string /* the question as it was shown (Needs you's row, the island's card): another by now isn't answered by this pick */ }) {
  const r = flowGet(o)
  const w = r.wait
  if (r.status !== 'waiting' || !w || !('options' in w)) throw new Error('that run isn’t asking anything')
  if (o.q !== undefined && o.q !== w.question) throw new Error('it asks something else now')
  const label = w.options[o.n]
  if (label === undefined) throw new Error(`choice ${o.n}? 0 to ${w.options.length - 1}`)
  const b = blockOf(r, r.cur)!
  if (w.kind === 'agent-ask' && o.n < w.options.length - 1) {
    // the agent's menu, as its keys would pick it (core reads it again: a changed menu is refused, the run still asks)
    await coreAnswer({ tab: w.tab, n: w.ns[o.n], label })
    say(r, `${blockName(b)}: you answered ${label}`)
    if (r.wait === w) Object.assign(r, { status: 'running' as FlowStatus, wait: { kind: 'agent', tab: w.tab, since: Date.now(), used: w.used } }) // unless its turn ended meanwhile
    touch()
    return r
  }
  if (w.kind === 'stuck' && w.cut) return cutAnswer(r, b, w, w.cut, label)
  const typed = String(o.text ?? '').trim()
  if (w.kind === 'ask') r.vars.answer = typed || label // yours: a confirm's or a retry's button isn't words for a prompt
  r.wait = undefined
  r.status = 'running'
  if (w.kind === 'decide') {
    // yours is the answer (a score's: its level's number), then the next it isn't sure of
    const k = `steps.${b.id}.${w.key}`
    r.vars[k] = /^\d+: /.test(label) ? label.slice(0, label.indexOf(':')) : label
    r.vars[`${k}.you`] = 'yes'
    const q = b.qs?.find(x => x.name === w.key)
    if (q?.type === 'score') (r.vars[`${k}.score`] = r.vars[k]), (r.vars[`${k}.level`] = q.opts[Number(r.vars[k])]?.text ?? '')
    say(r, `${blockName(b)}: ${w.key} is ${label}, you said`)
    if (w.rest.length) return unsure(r, b, w.rest), r
    return leave(r, b, routeOf(r, b), `you settled ${w.key}: ${label}`, true), r
  }
  if (w.kind === 'ask') return leave(r, b, label, `you: ${label}${typed ? ` · “${clip(typed, 80)}”` : ''}`, true), r
  if (o.n === w.options.length - 1) {
    if (budgetAsked(w) && w.tab && tabStatus(w.tab) === 'running') flowEsc(r, w.tab, 'you stopped it, past its budget') // past its budget mid turn: the turn stops with it
    return decide(r, b, 'stop', 'you stopped it', true), finish(r, 'stopped', 'you stopped it'), r
  }
  if (w.kind === 'sim') return leave(r, b, label, `you picked ${label}`, true), r // W7
  if (w.kind === 'stuck' && label.startsWith('Give it ') && r.budget) {
    // its budget, past: half of its first one more than it used (a turn may run past it), this run only; the block
    // again, its visit and turns as they were; an agent's turn still under way goes on instead (W2)
    const base = r.flow.budget ?? r.budget
    if (label.includes('$')) r.budget.usd = Math.max(r.budget.usd ?? 0, budgetNow(r)) + (base.usd ?? 0) / 2
    else r.budget.ms = Math.max(r.budget.ms ?? 0, r.spent ?? 0) + (base.ms ?? 0) / 2
    say(r, `its budget: ${budgetText(r.budget)} now`)
    decide(r, b, 'again', `you: ${label}`, true)
    if (w.tab && !w.capped && tabStatus(w.tab) === 'running') return Object.assign(r, { wait: { kind: 'agent', tab: w.tab, since: Date.now(), used: w.used ?? 0 } }), touch(), r
    return enter(r, b, true), r
  }
  if (w.kind === 'stuck' && w.tab) {
    // a stalled agent: checked in on again (its clock on, without the time you took), skipped (its turn stopped first),
    // or tried again (the same; Nudge again too once it isn't working: a nudge would be a prompt of its own)
    const tab = w.tab
    if (label === 'Nudge again' && tabStatus(tab) === 'running') {
      r.wait = { kind: 'agent', tab, since: Date.now(), used: w.used }
      return nudge(r, b, r.wait, Date.now()), r
    }
    if (label === 'Skip it') return esc(r, b, tab, 'you skipped its block', () => (keepVars(r, b, { [`steps.${b.id}.answer`]: '' }), leave(r, b, 'next', 'you skipped it', true))), r
    decide(r, b, 'again', `you: ${label}`, true)
    return esc(r, b, tab, 'its block is tried again', () => tryAgain(r, b)), r
  }
  if (w.kind === 'stuck' && w.form) return enter(r, b, true), r // W36: its window again, its visit as it was
  decide(r, b, w.kind === 'confirm' ? 'yes' : 'again', `you: ${label}`, true)
  if (w.kind === 'confirm') return say(r, `${blockName(b)}: you said do it`), void act(r, b).catch(e => stuck(r, b, `${blockName(b)}: ${(e as Error).message}`)), r
  tryAgain(r, b)
  return r
}
// W115: a command a restart cut, as you said: run again (the old one ended first), taken as done, or the run stopped
async function cutAnswer(r: FlowRun, b: Block, w: FlowWait, ids: string[], label: string) {
  const marks = ids.flatMap(id => r.cmds?.[id] ?? [])
  const alive = (await Promise.all(marks.map(cmdAlive))).some(Boolean)
  if (label === CUT_DONE && alive) throw new Error('it still runs: wait for its end, or End it and run again')
  if (label !== CUT_DONE) await Promise.all(marks.map(async m => (await cmdAlive(m)) && cmdEnd(m)))
  if (r.wait !== w) throw new Error('it asks something else now')
  cmdOver(r)
  Object.assign(r, { wait: undefined, status: 'running' as FlowStatus })
  if (label === 'Stop the run') return decide(r, b, 'stop', 'you stopped it', true), finish(r, 'stopped', 'you stopped it'), r
  if (label !== CUT_DONE) return decide(r, b, 'again', `you: ${label}`, true), enter(r, b, true), r
  // what it printed is gone: its out: names empty, never the braces or an earlier visit's (as flowStepOverride's)
  for (const c of ids.map(id => b.children?.find(x => x.id === id) ?? b)) keepVars(r, c, { [`steps.${c.id}.output`]: '', [`steps.${c.id}.code`]: '0', ...Object.fromEntries((c.out ?? []).map(k => [`steps.${c.id}.${k}`, ''])) })
  if (b.kind !== 'parallel') return leave(r, b, 'ok', 'you said it’s done', true), r
  for (const id of ids) ((r.par ??= {})[b.id] ??= {})[id] = 'ok'
  return say(r, `${blockName(b)}: ${ids.join(', ')}: you said it’s done`), enter(r, b, true), r
}
// W37: a step the run is stuck on, passed over by you: it leaves by one of its own ways, what it should have given (its
// answer, else its output; a block with a schema: JSON that matches it) yours to say. The user's alone (gates.ts)
export function flowStepOverride(o: { id: string; exit: string; output?: string }) {
  const r = flowGet(o)
  const w = r.wait
  if (r.status !== 'waiting' || w?.kind !== 'stuck' || r.sim) throw new Error("that run isn't stuck on a step")
  const b = blockOf(r, r.cur)!
  const ways = exitsOf(b).filter(e => !e.max).map(e => e.name)
  if (!ways.includes(o.exit)) throw new Error(`${blockName(b)} has no way ${String(o.exit).slice(0, 40)}: ${ways.join(', ')}`)
  const given = typeof o.output === 'string' && o.output.trim() ? o.output.slice(0, ANSWER_MAX) : undefined
  const vars: Record<string, string> = {}
  if (given !== undefined) {
    const a = agentAnswer(b, { last: given, failed: false }, x => x)
    if (a.errors.length) throw new Error(`its output doesn't match ${b.kind === 'popup' ? 'its form' : 'its schema'}: ${clip(a.errors[0], 200)}`)
    Object.assign(vars, a.vars, b.kind === 'run' || b.kind === 'webhook' ? { [`steps.${b.id}.output`]: given } : {})
  }
  const go = () => {
    kill0(r)
    Object.assign(r, { status: 'running' as FlowStatus, wait: undefined, resumed: undefined })
    if (given !== undefined) keepVars(r, b, vars), b.out?.length && outs(r, b, given)
    else {
      // nothing given: what the blocks after it read of it is empty, never the braces or what an earlier visit gave; a
      // command's out: names stay as it printed them now
      if (b.schema) keepVars(r, b, {})
      for (const k of [...(SCHEMA_KINDS.includes(b.kind) ? ['answer'] : []), ...(b.out ?? [])].map(k => `steps.${b.id}.${k}`)) r.vars[k] = (b.kind === 'run' && r.vars[k]) || ''
    }
    leave(r, b, o.exit, `you passed it over: ${o.exit}${given === undefined ? '' : `, its output yours: “${clip(given, 60)}”`}`, true)
  }
  if (w.tab && tabStatus(w.tab) === 'running') (r.status = 'running'), esc(r, b, w.tab, 'you moved it past its block', go) // a stalled agent's turn, stopped first
  else go()
  return r
}
// its working time (spent): brought up to date at each block, each flowTick and its end, what passed while it was
// running since the last look (flowResume restarts the clock: Laki closed isn't working time). ponytail: a change of
// status between two looks counts as the later one's (a few seconds); the Mac asleep mid-run counts
function sample(r: FlowRun, now = Date.now()) {
  const from = r.clock ?? now
  if (r.status === 'running' && !parLimits(r) && !dayStill(r) && now > from) r.spent = (r.spent ?? 0) + awake(from, now)
  r.clock = Math.max(now, from)
}
// past its budget (spent, or cost: its AI calls', decisions' and agents' turns', the one under way too): what's used up;
// a dry run never stops for it
function spend(r: FlowRun, now = Date.now()): 'time' | 'money' | undefined {
  sample(r, now)
  if (!r.budget || r.dry || r.sim) return
  if (r.budget.ms && (r.spent ?? 0) >= r.budget.ms) return 'time'
  if (r.budget.usd && budgetNow(r) >= r.budget.usd) return 'money'
}
// it asks as the turns limit does: Give it more (half the run's first budget, this run only) or Stop the run
// more: an agent's turn under way (W2): it goes on meanwhile, its turn's end still taken; Stop the run stops it (Esc)
function budgetAsk(r: FlowRun, b: Block, more?: { tab: string; used: number }) {
  const over = spend(r)
  const base = r.flow.budget ?? r.budget ?? {}
  if (over === 'time') stuck(r, b, `its budget: ${minutes(r.budget!.ms!)} used`, [`Give it ${minutes(base.ms! / 2)} more`, 'Stop the run'], more)
  else if (over === 'money') stuck(r, b, `its budget: ${budgetNow(r) - costNow(r) > 1e-9 ? '~' : ''}${dollars(r.budget!.usd!)} spent on AI calls and agents' turns`, [`Give it ${dollars(base.usd! / 2)} more`, 'Stop the run'], more)
}

// stuck's Try again: the block again, its count and the turns given back
function tryAgain(r: FlowRun, b: Block) {
  if (r.turns >= (r.flow.turns ?? TURNS)) r.turns = 0
  r.visits[b.id] = 0
  say(r, `${blockName(b)}: again`)
  enter(r, b)
}

function kill0(r: FlowRun) {
  quiet.delete(r.id)
  looked.delete(r.id)
  const c = procs.get(r.id)
  procs.delete(r.id), cmdOver(r)
  if (c) kill(c)
  calls.get(r.id)?.abort()
  calls.delete(r.id)
}

// shows: an end block's popover and window (its words)
function finish(r: FlowRun, status: FlowStatus, why: string, notify?: boolean, phone?: boolean, shows?: Pick<Block, 'popover' | 'modal' | 'id'>) {
  if (!live(r)) return
  sample(r)
  kill0(r)
  if (r.meter) counted(r) // an agent's turn under way: what it cost so far
  if (r.wait?.kind === 'agent') unqueue(r.wait.tab, r.wait.queued) // its prompt not typed yet: never, now
  delete r.hold // a pause asked for: nothing left to pause
  Object.assign(r, { status, ended: Date.now(), wait: undefined })
  for (const sp of r.spans ?? []) if (sp.end === undefined) spanEnd(r, sp, r.ended!)
  say(r, `${status}: ${why}`)
  // ended ones past FLOWS_KEPT go, the oldest first; simulations (W7) counted apart: they never push a real run out
  const same = (x: FlowRun) => !x.sim === !r.sim
  const ended = runs().filter(x => !live(x) && same(x))
  if (ended.length > FLOWS_KEPT) state.flows = runs().filter(x => live(x) || !same(x) || ended.indexOf(x) >= ended.length - FLOWS_KEPT)
  for (const x of [...ended].sort((a, b) => (a.ended ?? 0) - (b.ended ?? 0)).slice(0, -DETAILED)) if (x.log.some(l => l.includes('\n'))) x.log = x.log.map(bare) // the ones that ended before: their lines
  tally(r)
  touch()
  if (shows?.modal) r.shown = [...(r.shown ?? []), { at: Date.now(), block: shows.id, title: `${r.flow.name}: ${status}`, body: why }].slice(-20)
  if (r.sim) return void next() // W7: no event, notification, push, schedule or archive
  setImmediate(waitsLook) // W71
  toBot(r, status, why, status === 'done' ? 'done' : 'bad')
  if (r.fromBot) workEnds('flow', r.id, [botChat(r.fromBot.id, r.fromBot.thread)], { how: status === 'done' || status === 'failed' ? status : 'stopped', at: r.ended! }) // U169
  widgetEvent('flow.ended', { run: r.id, workflow: { id: r.workflow, name: r.flow.name }, status, why }, r.ws, undefined, { ...(r.by && { from: { agent: r.by } }), hops: (r.hops ?? 0) + 1 }) // an agent's run: its end is the agent's event; one hop more than the event that started it
  broadcast({ ev: 'flow', id: r.id, ws: r.ws, kind: 'end', status, name: r.flow.name, text: why, notify: !!notify || status === 'failed', popover: !!shows?.popover, modal: !!shows?.modal })
  if (phone && !wsHidden(wsOf(r))) flowPhone(r.flow.name, wsOf(r)?.name, status === 'done' ? 'is done' : status, why) // Recording mode: a private one's never
  else if (status === 'failed' && !r.dry && !wsHidden(wsOf(r)) && !mutedWs(wsOf(r)) && state.flowStats?.[agentKey(r.source, r.workflow, r.source === 'project' ? r.project : undefined)]?.fails === 1) flowPhone(r.flow.name, wsOf(r)?.name, 'failed', why) // W32: a failed run with no end's phone: yes (no workspace, archived, a failed end), its first in a row only (tally's fails): none again till one ends done
  scheduleFlowEnded(r.id, status, why) // T1: a scheduled task's run of it says how it ended
  next() // its slot
  void tidy(r)
}

// a run that ended, in its workflow's tally (not a dry run's): its time and cost, failed ones in a row (a done one
// starts them over, a stopped one leaves them be); the PAUSE_AFTERth in a row that started by itself pauses it. Cost:
// its AI calls', decisions' and agents' turns' (not those of agents Laki can't price: uncounted)
function tally(r: FlowRun) {
  if (r.dry || r.sim) return
  const k = agentKey(r.source, r.workflow, r.source === 'project' ? r.project : undefined)
  const st = ((state.flowStats ??= {})[k] ??= { total: 0, recent: [], fails: 0 })
  st.total++
  st.recent = [...st.recent, { at: r.ended ?? Date.now(), status: r.status, ms: (r.ended ?? Date.now()) - r.started, ...(r.cost && { cost: r.cost }), ...(r.uncounted?.length && { unknown: true as const }) }].slice(-STATS_RECENT)
  if (r.status === 'done') st.fails = 0
  else if (r.status === 'failed') st.fails++
  if (r.status !== 'failed' || st.fails < PAUSE_AFTER || st.paused || !/^(event|schedule) /.test(r.trigger)) return
  st.paused = { at: Date.now(), why: `${st.fails} failed runs in a row`, auto: true, name: r.flow.name, run: r.id }
  say(r, `${r.flow.name} paused: ${st.paused.why} (events and its schedules don't start it until you turn it on again)`)
  broadcast({ ev: 'flow', kind: 'paused', name: r.flow.name, wf: { id: r.workflow, source: r.source, project: r.source === 'project' ? r.project : undefined }, text: st.paused.why })
  flowPhone(r.flow.name, undefined, 'is paused', `${st.paused.why}: events and its schedules don't start it until you turn it on again`)
  flowFiles.at = Date.now() // the list's stats
}

// paused (on: false) or on again (on: true, its failures in a row forgotten); the app's, the CLI's laki flow on
export function flowPause(o: Ref & { on: boolean }, why = 'you paused it') {
  on()
  let wf: WorkflowItem
  try {
    wf = flowFind(o)
  } catch (e) {
    // on again, one that's gone (its file deleted, its project's folder): its tally goes, and Needs you's card with it
    const k = o.source && agentKey(o.source, o.id, o.source === 'project' ? o.project : undefined)
    if (!o.on || !k || !state.flowStats?.[k]) throw e
    delete state.flowStats[k]
    touch()
    return undefined
  }
  if (wf.source === 'builtin') throw template(wf.name)
  const k = agentKey(wf.source, wf.id, wf.project)
  const st = ((state.flowStats ??= {})[k] ??= { total: 0, recent: [], fails: 0 })
  if (o.on) (st.fails = 0), delete st.paused
  else st.paused = { at: Date.now(), why }
  flowFiles.at = Date.now()
  touch()
  return flowFind({ id: wf.id, source: wf.source, project: wf.project })
}

// ---------- W10: share a workflow as a clean file (shared flowPortable: this Mac's projects, profiles, paths and secrets
// as inputs), and import one. flowImport only reads it (its inputs, what it would do, the parser's error): nothing is
// saved or run; flowImportSave fills its inputs, saves it as yours, turned off (paused: no event or schedule starts it
// until you turn it on). All three the user's (AGENT_NO)
export function flowExport(o: Ref) {
  const wf = flowFind(o)
  const proj = state.projects.find(p => p.id === (wf.project ?? o.project))
  const r = flowPortable(wf, { laki: VERSION, home: homedir(), root: proj?.path, projects: state.projects.filter(p => !p.kind).map(p => ({ id: p.id, name: p.name })), profiles: presets().map(p => ({ name: p.name, agent: p.agent })) })
  return { name: wf.name, id: wf.id, ...r }
}
function imported(text: unknown, values?: Record<string, string>) {
  const { inputs, body } = portableInputs(String(text ?? ''))
  if (!body.trim()) throw new Error("an empty file: export one from a workflow's ⋯ › Share…")
  if (Buffer.byteLength(body) > MAX_FILE) throw new Error('a workflow file is 256 KB at most')
  const dummy = Object.fromEntries(inputs.map(i => [i.name, i.kind === 'profile' ? (i.agent ?? 'claude') : i.kind === 'root' || i.kind === 'home' ? '/x' : i.name]))
  const filled = portableFill(body, inputs, values ?? dummy)
  const { workflow, problems } = parse(filled, 'import')
  if (problems.length) throw new Error(`not a workflow Laki reads: ${problems.slice(0, 3).join('; ')}`)
  return { inputs, workflow, filled }
}
export function flowImport(o: { text?: unknown }) {
  on()
  const { inputs, workflow } = imported(o.text)
  return { name: workflow.name, inputs, summary: flowSummary(workflow), problems: check(workflow) }
}
export function flowImportSave(o: { text?: unknown; inputs?: Record<string, unknown> }) {
  on()
  const { inputs } = imported(o.text)
  const values: Record<string, string> = {}
  for (const i of inputs) {
    const v = String(o.inputs?.[i.name] ?? '').trim()
    if (!v || /[\n\r]/.test(v)) throw new Error(`{{${i.name}}}: fill it in (one line)`)
    if (i.kind === 'project') values[i.name] = findProject(v).name
    else if (i.kind === 'profile') {
      const p = presets().find(x => x.name === v)
      if (!p) throw new Error(`{{${i.name}}}: no profile ${v}`)
      if (i.agent && p.agent !== i.agent) throw new Error(`{{${i.name}}}: ${v} is a ${p.agent} profile; this one was ${i.agent}'s`)
      values[i.name] = v
    } else if ((i.kind === 'root' || i.kind === 'home') && !isAbsolute(v)) throw new Error(`{{${i.name}}}: a folder's full path`)
    else values[i.name] = v
  }
  const { workflow, filled } = imported(o.text, values)
  const base = workflow.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'workflow'
  let id = base
  for (let n = 2; existsSync(join(yoursDir(), `${id}.md`)); n++) id = `${base}-${n}`
  flowSave({ id, source: 'yours', text: filled })
  flowPause({ id, source: 'yours', on: false }, 'imported: turn it on to let its events and schedules start it')
  log(`workflow imported as ${id} (${workflow.name}), off`)
  return flowFind({ id, source: 'yours' })
}

// when done: archive (unset: a worktree run's) archives the worktree the run made once it ended done with nothing
// uncommitted; one that failed or stopped, has something uncommitted, or wasn't the run's (runs in: here, a ws given,
// the project's folder) stays. The log says which
async function tidy(r: FlowRun) {
  const ws = wsOf(r)
  if (!ws || ws.archived) return
  const name = ws.name ?? ws.id
  const stays = (why: string) => (say(r, `${name} stays: ${why}`), touch())
  if (r.status !== 'done') return stays(`the run ${r.status === 'failed' ? 'failed' : 'was stopped'}`)
  if (r.flow.done === 'keep') return stays('when done: keep')
  if (ws.flow !== r.id || ws.kind !== 'worktree') return stays("the run didn't make it") // runs in: main or here, a ws given: unset is keep
  if (r.dry) return stays('a dry run: archiving is said, not done')
  tidying.add(ws.id) // archive gates may take a while: no Run from here in it meanwhile (picked)
  try {
    const x = await wsArchive(ws.id, { ifClean: true, by: 'workflow', agent: r.by, ...cause(r) })
    if (x?.dirty) return stays(x.subs || x.ignored ? unsavedWhy(x) : `${x.dirty} file${x.dirty === 1 ? '' : 's'} not committed`)
    if (x?.held) return stays(x.held.map(h => `${h.name}: ${h.why}`).join('; '))
    say(r, `${name} archived: the run is done (Restore brings it back)`)
  } catch (e) {
    return stays((e as Error).message)
  } finally {
    tidying.delete(ws.id)
  }
  touch()
}
const tidying = new Set<string>()

// Pause after this block (on: true): the block it's on finishes, then the run parks before the next (park); Resume (on:
// false) enters it then, once: the wait is gone before it does. On a run still pausing, Resume only takes the pause back.
// A parked run frees its at once: slot (FREES), as a run waiting for you does; Resume takes one again, or waits for it
export function flowHold(o: { id: string; on: boolean }, step = false) {
  const r = flowGet(o)
  if (typeof o.on !== 'boolean') throw new Error('on: true pauses, false resumes')
  if (!live(r)) throw new Error(`that run is ${r.status} already`)
  const w = r.wait
  if (o.on) {
    if (r.status === 'queued') throw new Error("that run hasn't started yet")
    if (w?.kind === 'hold') throw new Error('that run is paused already')
    if (!r.hold) (r.hold = Date.now()), say(r, `pausing: ${r.cur ? `${blockName(blockOf(r, r.cur) ?? ({ id: r.cur } as Block))} finishes, then ` : ''}no next block starts until Resume`), touch()
    return r
  }
  if (w?.kind !== 'hold') {
    if (!r.hold) throw new Error(r.wait?.kind === 'limit' ? 'that run waits for its usage limit to reset: it goes on by itself' : "that run isn't paused")
    delete r.hold
    say(r, 'Resume: the pause is taken back')
    touch()
    return r
  }
  Object.assign(r, { status: 'running' as FlowStatus, wait: undefined, clock: Date.now(), stepMode: step || undefined })
  say(r, step ? 'Step: one block, then paused again' : 'Resume')
  const b = blockOf(r, r.cur)
  if (b) r.past = b.id // its breakpoint, the one it was parked at, lets it in
  if (w.end !== undefined || !b) finish(r, 'done', w.end || 'the end')
  else enter(r, b, !!w.again)
  return r
}

// Step (the user's alone: gates.ts): a parked run enters the block it's parked before, then parks before the next one
// it comes to (stepMode; a for-each's or a call's blocks are each one); Resume (Continue) runs on from there
export function flowStep(o: { id: string }) {
  const r = flowGet(o)
  if (r.wait?.kind !== 'hold') throw new Error("that run isn't paused: Pause after this block first")
  return flowHold({ id: r.id, on: false }, true)
}

// a breakpoint on a live run (the canvas's dot; the user's alone): it parks before that block each time it comes to it
export function flowBreak(o: { id: string; block: string; on: boolean }) {
  const r = flowGet(o)
  if (!live(r)) throw new Error(`that run is ${r.status} already`)
  if (typeof o.block !== 'string' || !blockOf(r, o.block)) throw new Error('which block? one of its run')
  const s = new Set(r.breakpoints)
  if (o.on) s.add(o.block)
  else s.delete(o.block)
  r.breakpoints = s.size ? [...s].slice(0, BREAKS_MAX) : undefined
  touch()
  return r
}

// a paused run's variable, changed before it goes on (the user's alone: gates.ts): the next block reads it; its log
// says so, the value masked as every log line is (scrub: the env's values; redact: a secret's shape)
export function flowVarSet(o: { id: string; key: string; value: string }) {
  const r = flowGet(o)
  if (r.wait?.kind !== 'hold') throw new Error("that run isn't paused: a variable changes only while it's paused")
  const key = String(o.key ?? '').trim()
  if (!/^[A-Za-z_][\w.-]{0,79}$/.test(key) || key === '__proto__') throw new Error('which variable? its name: letters, digits, _ . and -') // __proto__: set, it would change nothing
  if (typeof o.value !== 'string' || o.value.length > ANSWER_MAX) throw new Error(`its value: text, at most ${ANSWER_MAX} characters`)
  r.vars[key] = o.value
  say(r, `you set {{${key}}} to ${redact(o.value.split('\n')[0]).slice(0, 80)}${o.value.includes('\n') ? '…' : ''}`)
  touch()
  return r
}

export function flowStop(o: { id: string }) {
  const r = flowGet(o)
  if (!live(r)) throw new Error(`that run is ${r.status} already`)
  finish(r, 'stopped', 'you stopped it')
  return r
}

// Run First: a queued run takes its workflow's next free slot, ahead of the others waiting (the newest promotion first);
// the queue and its at once stay as they are
export function flowFirst(o: { id: string }) {
  const r = flowGet(o)
  if (r.status !== 'queued') throw new Error(`that run is ${r.status}, not queued`)
  r.promoted = Date.now()
  say(r, 'Run First: it takes the next free slot')
  touch()
  next()
  return r
}

// a run off the list (a live one stops first); its workspace and tabs stay
export function flowForget(o: { id: string }) {
  const r = flowGet(o)
  if (live(r)) finish(r, 'stopped', 'you deleted it')
  state.flows = runs().filter(x => x !== r)
  const ws = wsOf(r)
  if (ws?.flow === r.id) delete ws.flow // its row's mark
  for (const t of state.tabs) if (t.flow === r.id) delete t.flow // and its sessions' link
  touch()
  return { ok: true }
}

// every 5 s: waits, agents that went away, workspaces that did
let tickSaved = 0
export function flowTick(at?: number, slept?: number /* tests: the Mac slept this long, up to now */) {
  const now = at ?? Date.now()
  if (at === undefined) flowSlept(napTick(now)) // the ticker's own: a late one with no CPU used was asleep
  if (typeof slept === 'number' && slept > 0) flowSlept(now - slept, now)
  // W30: when it last ticked, for a restart's gap: in memory each tick, written a minute apart while a run goes (any other
  // save takes it too)
  state.flowTickAt = now
  if (now - tickSaved > 60_000 && runs().some(r => going(r))) (tickSaved = now), save()
  if (!flowsOn(state.settings) || safeOn()) return // safe mode: runs wait at their blocks until you leave it (safe.ts)
  waitsLook() // W71
  if (resumeLater) flowResume() // turned on since the start
  timers(now)
  for (const r of runs()) {
    if (!live(r)) continue
    if (r.status === 'running') safeSeen({ kind: 'workflow', id: r.workflow, name: r.flow.name || r.workflow, source: r.source, project: r.project })
    const b = blockOf(r, r.cur)
    const ws = wsOf(r)
    // past its budget: it asks now when what it does can stop and run again (a command, a wait on checks, a retry's
    // wait); else (an agent's turn, an AI call, a webhook, ship, a turn just ended) the next block asks
    const stops = r.wait?.kind === 'wait' || r.wait?.kind === 'retry' || (r.wait?.kind === 'run' && (procs.has(r.id) || parTabs.has(r.id))) // a parallel's agents: stopped (Esc), its block asks
    const over = b && spend(r, now) // its working time sampled each tick, running or not
    if (b && over && r.status === 'running' && stops) {
      budgetAsk(r, b)
      continue
    }
    // W2: an agent's turn past the $ budget: asked now, the turn goes on until you pick; at twice it, stopped (Esc)
    const w = r.wait
    if (b && over === 'money' && r.status === 'running' && w?.kind === 'agent' && !(w.queued !== undefined && tabOf(w.tab)?.queue?.includes(w.queued))) {
      budgetAsk(r, b, { tab: w.tab, used: usedOf(w, now) })
      continue
    }
    if (b && w?.kind === 'stuck' && w.tab && !w.capped && budgetAsked(w) && r.budget?.usd && !r.dry && budgetNow(r) >= 2 * r.budget.usd && tabStatus(w.tab) === 'running') {
      flowEsc(r, w.tab, `past twice its budget of ${dollars(r.budget.usd)}, ${dollars(budgetNow(r))} spent`)
      w.capped = true
      say(r, `${blockName(b)}: past twice its budget (${dollars(2 * r.budget.usd)}): its turn stopped`)
      touch()
      continue
    }
    for (const id of parTabs.get(r.id) ?? []) if (!alive(id)) parEnds.get(id)?.({ failed: true, last: `${tabOf(id)?.name ?? 'its tab'} stopped` }) // a parallel's agent closed
    if (r.ws && (!ws || ws.archived) && !(b?.kind === 'action' && b.action === 'archive')) {
      finish(r, 'failed', 'its workspace was archived or deleted')
      continue
    }
    if (!b) continue
    if (r.wait?.kind === 'ask' && r.status === 'waiting') askTick(r, b, r.wait, now)
    else if (r.wait?.kind === 'wait' && r.status === 'running') waitTick(r, b, now)
    else if (r.wait?.kind === 'day') dayOver() || enter(r, b, true, true); else if (r.wait?.kind === 'retry' && now >= r.wait.until) again(r, b)
    else if ((r.wait?.kind === 'agent' || r.wait?.kind === 'agent-ask' || r.wait?.kind === 'limit') && !alive(r.wait.tab)) leave(r, b, 'error', `${tabOf(r.wait.tab)?.name ?? 'its tab'} stopped`)
    else if (r.wait?.kind === 'agent-ask' && tabStatus(r.wait.tab) !== 'waiting') {
      // answered in its tab: the turn goes on
      say(r, `${blockName(b)}: answered in its tab`)
      Object.assign(r, { status: 'running' as FlowStatus, wait: { kind: 'agent', tab: r.wait.tab, since: now, used: r.wait.used } })
      touch()
    }
    else if (r.wait?.kind === 'agent' && r.status === 'running') agentTick(r, b, r.wait, now)
  }
  next()
}

// at the daemon's start: each run back at its block. An agent's turn was cut short: its tab resumes its chat first, and
// agent() tells that chat to finish (RESUMED), else asks a new one again; a command asks you first, unless its block says it may run again (W115: flowCmd.ts cutLook); asks wait on
// ponytail: a resume that fails after RESUMED went (core drops the chat within RESUME_FAIL) is a closed tab: the
// block's error way, not the prompt again
let resumeLater = false
const boot = Date.now() // runs started since were never cut short
export function flowResume() {
  const off = state.flowTickAt // W115
  // W30: the naps it knew, and the time it was off (its last tick to now) as one more: nobody's time either
  napsSet(state.flowNaps)
  if (state.flowTickAt && runs().some(going)) flowSlept(state.flowTickAt, Date.now(), 'Laki was off')
  for (const r of runs()) if (live(r) && r.clock) r.clock = Date.now() // its working time goes on from now
  resumeLater = !flowsOn(state.settings) || safeOn()
  if (resumeLater) return // off (or safe mode): they wait until it's on again
  const asks = (r: FlowRun) => r.status === 'waiting' && r.wait?.kind !== 'agent-ask' // yours wait on; an agent's ask was cut short with its turn
  // queued ones wait on (flowTick's next); one cut short before it had a workspace goes back in the queue
  const requeue = runs().filter(r => going(r) && !r.ws && !r.cur && r.started < boot)
  for (const r of requeue) (r.status = 'queued'), say(r, 'Laki restarted before its workspace was made: queued again')
  const back = runs().filter(r => going(r) && !asks(r) && r.wait?.kind !== 'hold' && r.started < boot) // parked: it waits for Resume
  const was = new Map(back.map(r => [r, r.cur]))
  const chats = new Map(back.map(r => [r, tabOf(r.cur && r.tabs[r.cur])?.resumeId])) // each agent's chat now: by the time it's entered a new one may have started
  // W4: a parallel block's agents' too, by child (r.parAt: the ones at work as Laki stopped)
  const kids = new Map(back.map(r => [r, Object.fromEntries(Object.entries(r.parAt?.[r.cur ?? ''] ?? {}).map(([c, t]) => [c, tabOf(t)?.resumeId ?? null]))]))
  for (const r of back) say(r, `Laki restarted: back at ${blockName(blockOf(r, r.cur) ?? ({ id: '?' } as Block))}`)
  if (!back.length) return void (requeue.length && save())
  save()
  setTimeout(() => {
    for (const r of back) {
      const b = blockOf(r, r.cur)
      if (!live(r) || !b || asks(r) || r.cur !== was.get(r)) continue // moved on meanwhile: that block is under way
      if (r.wait?.kind === 'wait' || r.wait?.kind === 'retry') continue // flowTick
      void cutLook(r, b, off).then(({ said, ask: q }) => {
        if (!live(r) || asks(r) || r.cur !== was.get(r)) return // stopped, or moved on, meanwhile
        for (const l of said) say(r, l)
        if (b.kind === 'agent') r.resumed = { block: b.id, chat: chats.get(r) }
        else if (b.kind === 'parallel') r.resumed = { block: b.id, chats: kids.get(r) }
        if (q) return ask(r, 'stuck', q.question, q.show, q.options, { cut: q.cut }) // W115: its agents' chats kept till you answer (cutAnswer enters it)
        for (const h of b.kind === 'parallel' ? (b.children ?? []).filter(c => !r.par?.[b.id]?.[c.id]) : [b]) if (h.kind === 'webhook' && h.method !== 'GET' && !r.dry) say(r, `${blockName(h)}: the restart cut its request short: sent again with the same idempotency-key`) // W50
        enter(r, b, true, true)
      }).catch(e => log(`workflow run ${r.id}: ${(e as Error).message}`))
    }
  }, RESUME_AFTER).unref()
}

export const flowStopAll = () => ((closing = true), cmdsKeep(runs()), [...new Set([...procs.keys(), ...calls.keys()])].forEach(id => kill0({ id } as FlowRun))) // shutdown: commands and requests end, a parallel's agents stay (closing)

// a scheduled task's workflow (schedule.ts' runSchedule): its run, through this file
flowHooks.start = o => flowStart(o)

// on: <event>: the event starts a run of each workflow that waits for it, in the event's workspace's project (a
// project's own workflow only in its project), the task the event's name. Refused (and said in laki widget events): no
// workspace, problems, one an agent wrote, one not trusted, past HOPS_MAX (a chain: A's flow.ended starts B, B's starts
// A, each one hop more), an event an agent sent to one with run: or outward blocks, a workflow's event of its own run (a
// loop), an only when: test that doesn't hold, and a second run for the workspace one came from (evWs) while one is live
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a) // daemon.log
// its only when: tests on the event (held: a matches stops at 200 ms): the first that doesn't hold, or one that throws
// At once, unless a matches test waits on the worker: from there on, a Promise
type Fails = string | undefined
function whenFails(wf: Workflow, payload: Record<string, unknown>, v?: Record<string, string>): Fails | Promise<Fails> {
  if (typeof payload.by === 'string' && wf.except?.includes(payload.by.toLowerCase())) return `except: @${payload.by}` // #3
  if (!wf.when?.length) return
  const vars = v ?? eventVars(payload) // only with tests: every event asks each workflow listening
  const tests: Exclude<Branch, 'else'>[] = []
  for (const t of wf.when) {
    const br = branchOf(t)
    if (!br || br === 'else' || br.test === 'js' || !br.of) return `only when: ${t}? not a test` // check() says so first
    tests.push(br)
  }
  const from = (i: number): Fails | Promise<Fails> => {
    for (; i < tests.length; i++) {
      const br = tests[i]
      const no = `only when: ${branchLabel(br)} doesn't hold`
      let yes: boolean | Promise<boolean>
      try {
        yes = held(vars[br.of!] ?? '', br.test, br.value)
      } catch (e) {
        return `only when: ${(e as Error).message}`
      }
      if (yes instanceof Promise) return yes.then(y => (y ? from(i + 1) : no), e => `only when: ${(e as Error).message}`)
      if (!yes) return no
    }
  }
  return from(0)
}
let listening: { at: number; files: number; list: WorkflowItem[] } | undefined
const onIt = (on: string | undefined, name: string) => on === name || (on === 'custom.*' && name.startsWith('custom.'))
// what one workflow does with one event, a real one or one tried (flowEvent): its start, or why not (untrusted: a real
// one's is told, refused). null: not this workflow's (a project's file changed since the list was read, or it's gone)
type Heard = { wf: WorkflowItem; start: Start } | { wf: WorkflowItem; hops: number; busy: FlowRun /* W71: its live run there, its file says what then */ } | { wf: WorkflowItem; why: string; untrusted?: boolean }
function fromEvent(wf: WorkflowItem, name: string, payload: Record<string, unknown>, ws: Workspace | undefined, o: { agent?: string; hops?: number; editor?: boolean; tried?: boolean }): Heard | null | Promise<Heard> {
  const hops = o.hops ?? 0
  if (wf.source === 'project') { // the repo's file as it is now (a pull or an agent's edit since the list was read): its trust too
    try {
      wf = flowFind({ id: wf.id, source: 'project', project: wf.project })
    } catch {
      return null // gone
    }
    if (!o.tried && !onIt(wf.on, name)) return null
  }
  const no = (why: string, untrusted?: boolean): Heard => ({ wf, why, ...(untrusted && { untrusted }) })
  const pj = ws?.project ?? (id => (typeof id === 'string' ? id : undefined))((payload.project as { id?: unknown } | undefined)?.id) // issue.labeled, webhook: a project, no workspace
  if (!pj) return no(`the event has no workspace, so no project${o.tried ? ': pick one' : ''}`)
  if (wf.source === 'project' && wf.project !== pj) return no(`${ws ? (ws.name ?? ws.id) : 'its project'} isn't in its project`)
  if (wf.problems.length) return no(wf.problems[0])
  if (wf.byAgent && !o.editor) return no('an agent wrote it: save it in Workflows first')
  if (wf.untrusted && !o.editor) return no(`from the repo, ${wf.changed ? 'changed since you allowed it' : 'not allowed as it is'}: open it in Workflows, then Allow or Save it`, true)
  if (hops > HOPS_MAX) return no(`${hops} hops: a loop of events? dropped`)
  if (!o.tried && wf.stats?.paused) return no(`paused: ${wf.stats.paused.why}; turn it on again in Workflows`) // a try is yours: Run starts a paused one too
  // ponytail: no switch to let agents' events run commands; add one to the workflow's head if it's wanted
  const all = o.agent ? everyBlock(wf) : [] // its calls' files read once
  if (o.agent && (bypass({ ...wf, blocks: all }).length || all.some(b => b.kind === 'run' || b.kind === 'webhook' || b.kind === 'extension' || b.kind === 'bot' || (b.kind === 'action' && OUTWARD.includes(b.action ?? ''))))) return no('an agent sent the event, and it runs commands, a webhook, a bot, outward actions or an agent that never asks')
  const mine = runs().filter(r => runOf(r, wf))
  const own = mine.find(r => r.id === payload.run || (!!ws && live(r) && (r.ws === ws.id || ws.flow === r.id || (!r.ws && !r.pick && r.where !== 'worktree' && r.status === 'running' && ws.kind === 'local' && ws.project === r.project))))
  // W71: in a run's own workspace: a tab's event, an agent's: the run's; else what its file says (one hop more each time: no loop)
  if (own && (own.id === payload.run || !wf.busy || o.tried || o.agent || payload.tab)) return no('its own run sent it')
  const rest = (fails: Fails): Heard => {
    if (fails) return no(fails)
    const on = own ?? (ws && runs().find(r => runOf(r, wf) && live(r) && r.evWs === ws.id))
    const next = own ? (own.hops ?? 0) + 1 : hops
    if (on && wf.busy && next > HOPS_MAX) return no(`${next} hops: a loop of events? dropped`)
    if (on && ws) return wf.busy && !o.tried ? { wf, busy: on, hops: next } : no(`a run of it is live for ${ws.name ?? ws.id}`) // a worktree run's ws is its own: evWs is where its event came from
    if (wf.where === 'here' && (!ws || ws.archived)) return no(ws ? `${ws.name ?? ws.id} is archived` : 'it runs here, and the event has no workspace')
    return { wf, start: { workflow: wf.id, source: wf.source, project: pj, ...(wf.where === 'here' && ws && { ws: ws.id }), task: name, trigger: `${o.tried ? 'try' : 'event'} ${name}`, event: payload, ...(ws && { evWs: ws.id }), hops, ...(o.agent && { agent: o.agent }), ...(o.editor && { editor: true }) } }
  }
  const fails = whenFails(wf, payload) // a matches test: in the worker, so a Promise
  return fails instanceof Promise ? fails.then(rest) : rest(fails)
}
function note(wf: WorkflowItem, e: FlowHeard, again = false) { // again: one already noted, its run or why since
  const k = agentKey(wf.source, wf.id, wf.project)
  if (!again) lastEvents.set(k, [e, ...(lastEvents.get(k) ?? [])].slice(0, FLOW_HEARD))
  eventsKeep()
  flowFiles.heard = Date.now() // the Workflows page reads the list again
  changed()
  return e
}
eventHooks.listens = (name, project) => flowsOn(state.settings) && flowList().some(w => w.on && w.source !== 'builtin' && onIt(w.on, name) && (!project || !w.project || w.project === project))
eventHooks.missed = (names, project, why) => {
  if (!flowsOn(state.settings)) return
  for (const w of flowList()) {
    const name = w.on && w.source !== 'builtin' && (w.source !== 'project' || w.project === project) && names.find(n => onIt(w.on, n))
    if (name) note(w, { at: Date.now(), event: name, why })
  }
}
eventHooks.flows = (name, payload, wsId, agent, hops = 0) => {
  const out = { flows: [] as string[], refused: [] as string[] }
  if (!flowsOn(state.settings)) return out
  const ws = wsId ? state.workspaces.find(w => w.id === wsId) : undefined
  const pj = ws?.project ?? (payload.project as { id?: string } | undefined)?.id // issue.labeled's, a webhook's: a project only
  const k = `${pj ?? ''}:${name}`
  heardNow(k, payload)
  if (!listening || listening.files !== flowFiles.at || Date.now() - listening.at > 10_000) listening = { at: Date.now(), files: flowFiles.at, list: flowList().filter(w => w.on && w.source !== 'builtin') } // ponytail: the files read again every 10 s, not at each event
  for (const w of listening.list) {
    if (!onIt(w.on, name)) continue
    if (w.source === 'project' && w.project !== pj) continue // a project's own: its events only
    const h = fromEvent(w, name, payload, ws, { agent, hops })
    // a matches test in its only when: its answer, then the same (the arrays filled then: the event's log shows it)
    const go = (h: Heard) => took(h, { name, payload, ws, agent, hops }, out)
    if (h instanceof Promise) void h.then(go, e => log(`workflow ${w.id} on ${name}: ${(e as Error).message}`))
    else if (h) go(h)
  }
  return out
}
type Came = { name: string; payload: Record<string, unknown>; ws?: Workspace; agent?: string; hops: number; e?: FlowHeard /* W71: its line in Last events, from when it waited */ }
function took(h: Heard, ev: Came, out: { flows: string[]; refused: string[] }) {
  const { name, ws } = ev
  const line = (why?: string) => {
    const e = ev.e ?? { at: Date.now(), event: name, ...(ws && { ws: ws.id }) }
    delete e.why
    return note(h.wf, Object.assign(e, why && { why }), !!ev.e)
  }
  if ('busy' in h) return busyTook(h.wf, h.busy, { ...ev, hops: Math.max(ev.hops, h.hops) }, out, line)
  if ('why' in h) {
    out.refused.push(`${h.wf.id}: ${h.why}`)
    log(`workflow ${h.wf.id} on ${name}: not started: ${h.why}`)
    if (h.untrusted) refused(h.wf, name)
    line(h.why)
    return
  }
  out.flows.push(h.wf.id)
  const e = line()
  flowStart(h.start).then(
    r => ((e.run = r.id), note(h.wf, e, true)),
    err => ((e.why = (err as Error).message), note(h.wf, e, true), log(`workflow ${h.wf.id} on ${name}: ${(err as Error).message}`)),
  )
}
// W71: an event while its run for that workspace is live: the newest one waits for that run's end (flowWaits.ts), or
// (restart) that run is stopped for it, unless it did something others see already
const wfKey = (w: { source: WorkflowSource; id: string; project?: string }) => agentKey(w.source, w.id, w.source === 'project' ? w.project : undefined)
function busyTook(wf: WorkflowItem, on: FlowRun, ev: Came, out: { flows: string[]; refused: string[] }, line: (why?: string) => FlowHeard) {
  const k = `${wfKey(wf)} ${ev.ws!.id}`
  const old = flowWaits.get(k)
  const was = old && heardLine(wf, old)
  if (was) (was.why = 'replaced by a newer event'), note(wf, was, true)
  const did = wf.busy === 'restart' ? acted(on) : undefined
  if (wf.busy === 'restart' && !did) {
    flowWait(k), on.wait?.kind === 'agent' && !tabOf(on.wait.tab)?.queue?.includes(on.wait.queued ?? '') && escDrawn(on, on.wait.tab, `a newer ${ev.name} came, it starts again on it`) // its agent's turn too, once typed (your own Stop leaves it): never two at work in one folder
    finish(on, 'stopped', `a newer ${ev.name} came: started again on it`)
    return heardAnew(wf, ev, out)
  }
  const why = `waits for its live run to end${did ? ` (that one got to ${blockName(did)} already: not stopped)` : ''}`
  out.refused.push(`${wf.id}: ${why}`)
  flowWait(k, { at: line(why).at, name: ev.name, payload: ev.payload, ws: ev.ws!.id, hops: ev.hops, ...(ev.agent && { agent: ev.agent }), wf: { id: wf.id, source: wf.source, ...(wf.project && { project: wf.project }) } })
}
const heardLine = (wf: Pick<WorkflowItem, 'source' | 'id' | 'project'>, w: { at: number; name: string }) => lastEvents.get(agentKey(wf.source, wf.id, wf.project))?.find(e => e.at === w.at && e.event === w.name)
function heardAnew(wf: WorkflowItem, ev: Came, out: { flows: string[]; refused: string[] }) {
  const h = fromEvent(wf, ev.name, ev.payload, ev.ws, { agent: ev.agent, hops: ev.hops })
  if (h instanceof Promise) void h.then(x => took(x, ev, out), e => log(`workflow ${wf.id} on ${ev.name}: ${(e as Error).message}`))
  else if (h) took(h, ev, out)
}
// the ones whose run ended, however it ended (finish; flowTick: a restart's, Workflows off meanwhile): looked at anew, as
// an event that comes now: the file as it is, its trust, its tests, a pause
function waitsLook() {
  if (!flowWaits.size || !flowsOn(state.settings) || safeOn()) return
  for (const [k, w] of [...flowWaits]) {
    if (runs().some(r => live(r) && (r.evWs === w.ws || r.ws === w.ws) && r.workflow === w.wf.id && r.source === w.wf.source && (w.wf.source !== 'project' || r.project === w.wf.project))) continue
    flowWait(k)
    let wf: WorkflowItem
    try {
      wf = flowFind(w.wf)
    } catch {
      continue // removed meanwhile
    }
    const ws = state.workspaces.find(x => x.id === w.ws)
    const ev = { name: w.name, payload: w.payload, ws, agent: w.agent, hops: w.hops, e: heardLine(wf, w) }
    if (!ws || !onIt(wf.on, w.name)) took({ wf, why: ws ? `it isn't on ${w.name} any more` : 'its workspace is gone' }, ev, { flows: [], refused: [] })
    else heardAnew(wf, ev, { flows: [], refused: [] })
  }
}

// a workflow tried as if on an event (Run's sheet, laki flow run --event): the payload it would get (given; else the
// last real one of its project, unless use: sample; else a sample), its {{event.…}}, each only when: test, whether it
// would start and why not; go: started the way a real one would be (fromEvent), its trigger "try <name>". A person's
// start: an untrusted repo workflow runs from the app's sheet (editor), never from the CLI; never a skip or a pause
export async function flowEvent(o: Ref & { event?: string; payload?: Record<string, unknown>; use?: 'last' | 'sample'; fixture?: string; ws?: string; go?: boolean; dry?: boolean; simulate?: boolean | { from?: string }; editor?: boolean; by?: 'agent'; agent?: string; budget?: string; inputs?: Record<string, string> }) {
  on()
  const pick = o.ws ? picked(o.ws, o.project) : undefined
  const wf = flowFind({ id: o.id, source: o.source, project: pick?.project ?? o.project }) // the workspace's project's first, as flowStart
  if (wf.source === 'builtin') throw template(wf.name)
  const project = pick?.project ?? wf.project ?? (o.project ? findProject(o.project).id : undefined)
  // a fixture's (.laki/workflows/fixtures), the repo's: data, in its own project (never a workspace it names: the one you
  // picked, below); for custom.*, the custom event it says it is
  const fx = o.fixture !== undefined && !o.payload ? fixtureRead(project, o.fixture) : undefined
  const fxEvent = typeof fx?.event === 'string' && fx.event.startsWith('custom.') && fx.event !== 'custom.*' ? fx.event : undefined
  const name = String(o.event || (wf.on === 'custom.*' ? (fxEvent ?? 'custom.test') : wf.on) || '')
  if (!name) throw new Error(`${wf.name} has no on: name an event (laki flow run --event <name>)`)
  if (name === 'custom.*' || !eventOk(name)) throw new Error(`${name}? an event: laki widget events lists them, or custom.<name>`)
  if (o.payload !== undefined && (!o.payload || typeof o.payload !== 'object' || Array.isArray(o.payload))) throw new Error('the event: a JSON object')
  if (o.payload && JSON.stringify(o.payload).length > 64 << 10) throw new Error('the event: 64 KB at most')
  const last = [...heard.entries()].filter(([k]) => (project ? k === `${project}:${name}` : k.endsWith(`:${name}`))).map(([, v]) => v).sort((a, b) => b.at - a.at)[0]
  // an agent's try: never the last real one (another workspace's answer or question, which screen and send ask for)
  const fixed = fx && (({ ws: _w, expect: _x, ...f }) => ({ ...f, event: name, at: Date.now(), project: { id: project!, name: findProject(project!).name } }))(fx)
  const from = o.payload ? 'given' : fixed ? 'fixture' : o.use !== 'sample' && last && o.by !== 'agent' ? 'last' : 'sample'
  let payload: Record<string, unknown> = from === 'given' ? { event: name, at: Date.now(), ...o.payload } : fixed ? fixed : from === 'last' ? last!.payload : sampleOf(name)
  if (pick && from !== 'last') payload = { ...payload, ws: eventWs(pick) } // the workspace you picked is the event's
  const wsId = (payload.ws as { id?: unknown } | undefined)?.id
  const ws = state.workspaces.find(w => w.id === wsId)
  const editor = !!o.editor && o.by !== 'agent'
  const h = await fromEvent(wf, name, payload, ws, { tried: true, editor, ...(o.agent && { agent: o.agent }) })
  const now = h?.wf ?? wf
  const lastWs = (last?.payload.ws as { name?: string } | undefined)?.name
  const vars = eventVars(payload)
  const res = {
    name,
    from,
    ...(last && o.by !== 'agent' && { last: { at: last.at, ...(lastWs && { ws: lastWs }) } }),
    payload,
    vars,
    when: await Promise.all((now.when ?? []).map(async t => ({ test: t, ok: !(await whenFails({ ...now, when: [t] }, payload, vars)) }))),
    start: !!h && 'start' in h,
    ...(!h ? { why: `${wf.name} is gone` } : 'why' in h ? { why: h.why } : {}),
  }
  if (!o.go) return res
  if (!h || !('start' in h)) throw new Error(res.why)
  if (o.simulate) return { ...res, run: (await flowStart({ ...h.start, simulate: { ...(typeof o.simulate === 'object' && o.simulate.from && { from: String(o.simulate.from) }), ...(fixed && { fixture: fixtureName(o.fixture) }) }, ...(o.inputs && { inputs: o.inputs }) })).id } // a dry run's trace: nothing runs, its ways worked out from the event where they can be
  const run = await flowStart({ ...h.start, dry: !!o.dry, ...(o.by && { by: o.by }), ...(o.budget !== undefined && { budget: o.budget }), ...(o.inputs && { inputs: o.inputs }) }) // its Start's inputs, as Run's sheet has them
  return { ...res, run: run.id }
}
// fixtures: saved events a dry run or a try starts from (flowEvent's fixture), each a JSON object in the project's
// checkout at .laki/workflows/fixtures/<name>.json, shared through git as its workflows are. Read and written only as
// plain files in plain folders (projectMemory.ts repoRead, repoWrite: no link on the way followed, nothing outside the
// repo), FIXTURE_MAX each; the names they may have: FIX_NAME. A repo's fixture is data: what a run would be told, never run
const FIXTURES = FIXTURE_DIR
const FIXTURES_LISTED = 100
const FIX_NAME = /^[\w][\w.-]{0,79}$/
const fixtureName = (v: unknown) => (n => (FIX_NAME.test(n) && !n.endsWith('.') ? n : (() => { throw new Error("a fixture's name: letters, digits, . _ or - (80 at most)") })()))(String(v ?? '').trim().replace(/\.json$/i, ''))
function fixtureRoot(project?: string) {
  if (!project) throw new Error('which project? (a fixture is in its checkout)')
  const p = findProject(project)
  if (p.host || p.kind) throw new Error(`${p.name}: fixtures are a checkout's on this Mac`)
  return p
}
function fixtureRead(project: string | undefined, name: unknown): Record<string, unknown> {
  const p = fixtureRoot(project)
  const n = fixtureName(name)
  const big = (lstatSync(join(p.path, FIXTURES, `${n}.json`), { throwIfNoEntry: false })?.size ?? 0) > FIXTURE_MAX // before it's read: repoRead takes 1 MB
  const text = big ? undefined : repoRead(p.path, `${FIXTURES}/${n}.json`)
  if (text === undefined) throw new Error(`no fixture ${n} in ${p.name} (${FIXTURES}/${n}.json: a plain file there, ${FIXTURE_MAX >> 10} KB at most)`)
  if (text.length > FIXTURE_MAX) throw new Error(`${n}.json: ${FIXTURE_MAX >> 10} KB at most`)
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch (e) {
    throw new Error(`${n}.json: not JSON (${(e as Error).message})`)
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${n}.json: an event, a JSON object`)
  return v as Record<string, unknown>
}
// the project's fixtures, by name, with the event each says it is
const flowFixtures = (o: { project?: string }) => {
  const p = fixtureRoot(o?.project)
  let names: string[]
  try {
    names = readdirSync(join(p.path, FIXTURES)).filter(f => /\.json$/i.test(f)).map(f => f.slice(0, -5)).filter(n => FIX_NAME.test(n)).sort().slice(0, FIXTURES_LISTED)
  } catch {
    return { fixtures: [] }
  }
  return { fixtures: names.flatMap(name => { try { const v = fixtureRead(p.id, name); return [{ name, ...(typeof v.event === 'string' && { event: v.event }) }] } catch { return [] } }) }
}
// Save the last one as a fixture: the newest payload of that event heard in the project, its
// strings redacted, into the checkout; a fixture of that name is replaced
const flowFixtureSave = (o: { project?: string; name?: unknown; event?: unknown }) => {
  const p = fixtureRoot(o?.project)
  const name = fixtureName(o.name)
  const ev = String(o.event ?? '')
  const last = heard.get(`${p.id}:${ev}`)
  if (!ev || !last) throw new Error(`no ${ev || 'event'} heard in ${p.name} yet: nothing to save`)
  const text = `${JSON.stringify(redactDeep({ ...last.payload, event: ev }), null, 2)}\n`
  if (text.length > FIXTURE_MAX) throw new Error(`that ${ev} is over ${FIXTURE_MAX >> 10} KB: not saved`)
  repoWrite(p.path, `${FIXTURES}/${name}.json`, text)
  return { name, path: join(p.path, FIXTURES, `${name}.json`) }
}
// W4: Save as expected (the Simulate panel's, a run from a fixture): its way through the workflow, worked out as laki
// flow check --fixtures does (shared simPath: nothing run), into the fixture's expect; the check then fails when it changes
const flowFixtureExpect = async (o: { project?: string; name?: unknown; workflow?: string; source?: WorkflowSource }) => {
  const p = fixtureRoot(o?.project)
  const name = fixtureName(o.name)
  const wf = flowFind({ id: String(o.workflow ?? ''), source: o.source, project: p.id })
  if (wf.problems.length) throw new Error(`${wf.name} can't run: ${wf.problems[0]}`)
  const fx = fixtureRead(p.id, name)
  const { path, end } = await simPath(wf, fixtureVars(wf, fx, state.settings?.flowVars), held)
  const text = `${JSON.stringify({ ...fx, expect: { workflow: wf.id, path } }, null, 2)}\n`
  if (text.length > FIXTURE_MAX) throw new Error(`${name}.json would be over ${FIXTURE_MAX >> 10} KB: not saved`)
  repoWrite(p.path, `${FIXTURES}/${name}.json`, text)
  return { name, path, end }
}
export const fixtureApi = { flowFixtures, flowFixtureSave, flowFixtureExpect, flowStepOverride }
flowHooks.find = o => flowFind(o)
// Answer from the phone (core's phoneTick): what a run waits on now (its block, question and choices: a push for an
// earlier question with the same choices never answers this one), and a tap's answer
flowHooks.waitKey = id => (r => (r?.status === 'waiting' && r.wait && 'options' in r.wait && r.wait.kind !== 'agent-ask' ? JSON.stringify({ at: r.cur, q: r.wait.question, options: r.wait.options }) : undefined))(runs().find(x => x.id === id))
flowHooks.answer = o => flowAnswer(o)
// a parked run's push (flowBreakPush): parked as it was then (its block and since when), and a tap's Continue, Step, Stop
flowHooks.holdKey = id => (r => (r?.status === 'paused' && r.wait?.kind === 'hold' && r.wait.brk ? JSON.stringify({ at: r.cur, since: r.at }) : undefined))(runs().find(x => x.id === id))
flowHooks.hold = o => (o.n === 1 ? flowHold({ id: o.id, on: false }) : o.n === 2 ? flowStep(o) : flowStop(o))
