// U169: the history of a bot's steps in its chat: each tool call as a record on its own line (AiMsg.step): which action,
// when it ended and how, facts from Laki's own state, and who it gave work to with how that went. Keys, ids, numbers and
// times only: never a word of an argument, a result, a path, an address, an error or the model's text. One exception, the
// owner's own ask (F284): `say`, for the tools on SAYS_FROM alone, one line with its paths cut to their last name and
// nothing at all where redact() finds a secret (stepSay); your own windows' only (chatFar). Built on U167's
// closed list (botDoing.ts); the daemon keeps the records (daemon/botSteps.ts). Pure: test/bot-steps.test.ts
import { doingKey, doingLine, doingSays, type DoingView, nameOfWs, short } from './botDoing.ts'
import type { AiMsg, BotView } from './types.ts'
import type { FlowView } from './workflow.ts'

export type StepHow = 'ok' | 'failed' | 'stopped' | 'unknown'
export type StepWhy = 'refused' | 'notFound' | 'timeout' | 'limit' | 'busy' | 'error' | 'restart' // restart: an unknown one's, Laki went while it ran
export type StepFacts = { ws?: string; project?: string; preset?: string; op?: string; pr?: number; prState?: string; checks?: string; files?: number; add?: number; del?: number; exit?: number }
export type StepOut = { how: 'done' | 'failed' | 'stopped' | 'gone' | 'unknown'; at: number; files?: number; add?: number; del?: number; pr?: number; check?: 'passed' | 'failed' }
export type StepTo = { kind: 'tab' | 'bot' | 'batch' | 'flow'; ws?: string; tab?: string; bot?: string; id?: string; at: number; out?: StepOut }
// call: a short hash of the backend's id; hid: how many arguments aren't shown; more: delegates left out (STEP_MAX, TO_MAX);
// lost: it gave work, to whom isn't known
export type BotStep = { say?: string /* F284 */; key: string; call: string; end?: number; how?: StepHow; why?: StepWhy; hid?: number; f?: StepFacts; to?: StepTo[]; more?: number; lost?: true }

export const STEP_MAX = 2048 // a step's JSON
export const TO_MAX = 8
const OPS = ['add', 'set', 'done', 'give', 'list']
// the keys that give work to another
export const GIVES: Record<string, StepTo['kind']> = { start: 'tab', tab: 'tab', message: 'tab', ask: 'tab', bot: 'bot', flow: 'flow', plan: 'batch' }
// what Laki's state says of an argument (the daemon's: only what this bot may see)
export type StepState = { ws(args: unknown): string | undefined; project(ref: unknown): string | undefined; preset(name: unknown): string | undefined; clean?: (text: string) => string /* F284: the daemon's redact; none: no say (the setting off) */; facts(ws: string): Pick<StepFacts, 'pr' | 'prState' | 'checks' | 'files' | 'add' | 'del'> }
const has = <T extends string>(all: readonly T[], x: unknown): x is T => typeof x === 'string' && (all as readonly string[]).includes(x)
const objOf = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
const PR_KEYS = ['pr', 'rerun', 'comment', 'merge', 'ship']

// F284: what a call did in one line, only for these, from the one field named: Bash's own description (never its command),
// a file's name (never where it is)
const SAYS_FROM: Record<string, string> = { Bash: 'description', Read: 'file_path', Write: 'file_path', Edit: 'file_path' }
export const SAY_MAX = 100
export function stepSay(name: unknown, args: unknown, clean: StepState['clean']): { from: string; say: string } | undefined {
  const from = typeof name === 'string' && Object.hasOwn(SAYS_FROM, name) ? SAYS_FROM[name] : undefined
  const raw = from && objOf(args)[from]
  if (!clean || typeof raw !== 'string' || clean(raw) !== raw) return // a secret's shape anywhere in it: nothing
  const last = (w: string) => (/:\/\//.test(w) ? '…' : w.replace(/[\\/]+(?=["'`).,;:!?\]]*$)/, '').replace(/^.*[\\/]/, '')) // a web address: not even its end
  const line = raw.replace(/[\p{C}\s]+/gu, ' ').trim()
  const say = (from === 'file_path' ? last(line) : line.split(' ').map(w => (/[\\/]/.test(w) ? last(w) : w)).join(' ')).trim()
  if (!say || clean(say) !== say) return
  return { from: from!, say: say.length > SAY_MAX ? `${say.slice(0, SAY_MAX - 1)}…` : say }
}
// F284: a chat as a far client gets it (remote access, a phone): a tool line by its tool's name alone, an answer without
// its trace (each call's arguments and result)
export const farLine = (m: AiMsg): AiMsg =>
  m.trace ? (({ trace: _, ...rest }) => rest)(m) : m.role !== 'tool' || m.laki ? m : { ...m, text: m.text.split(' ', 1)[0], ...(m.step && { step: (({ say: _, ...rest }) => rest)(m.step) }) }
export function stepOf(name: unknown, args: unknown, call: string, state: StepState): BotStep {
  const key = doingKey(name, args) ?? 'other'
  if (key === 'other') return { key, call, ...(n => n && { hid: n })(Object.keys(objOf(args)).length) }
  const a = objOf(args)
  const f: StepFacts = {}
  const seen = new Set<string>()
  const take = <K extends keyof StepFacts>(k: K, v: StepFacts[K] | undefined, ...from: string[]) => void (v !== undefined && ((f[k] = v), from.forEach(x => seen.add(x))))
  take('ws', state.ws(a), ...(typeof a.ws === 'string' ? ['ws'] : ['target']))
  take('project', state.project(a.project), 'project')
  take('preset', state.preset(a.preset), 'preset')
  if (key.startsWith('task') || key === 'give') take('op', has(OPS, a.op) ? a.op : undefined, 'op')
  if (key === 'rerun') seen.add(key) // its words say it
  const does = stepSay(name, args, state.clean)
  if (does) seen.add(does.from)
  const hid = Object.keys(a).filter(k => a[k] !== undefined && !seen.has(k)).length
  return { key, call, ...(does && { say: does.say }), ...(hid && { hid }), ...(Object.keys(f).length && { f }) }
}
// why a call failed, by its error's shape: the text itself is never kept
export function whyOf(error: unknown): StepWhy {
  const e = (typeof error === 'string' ? error : (JSON.stringify(error) ?? '')).slice(0, 4000).toLowerCase()
  if (/\b(refused|denied|not allowed|may (not|only)|said no|permission|never yours|needs? your yes|the user's (alone|only)|only the user)\b/.test(e)) return 'refused'
  if (/timed? ?out|timeout|took too long|minutes: /.test(e)) return 'timeout'
  if (/\blimit|rate.?limit|over its spend|spend (a day|a month|cap)|more (tomorrow|next month)|at once\b/.test(e)) return 'limit'
  if (/\bbusy\b|still at work|at work already|already runs/.test(e)) return 'busy'
  if (/\bno (such |open |live )?(workspace|tab|project|bot|agent|pr|file|tool|task|run|batch|workflow|spec|note)\b|not found|\bis gone\b|enoent|doesn't exist|no longer/.test(e)) return 'notFound'
  return 'error'
}
// a result's text, whatever a backend wraps it in: a string, MCP's content blocks, { content }
export function resultText(r: unknown, depth = 0): string {
  if (typeof r === 'string') return r.slice(0, 200_000)
  if (!r || typeof r !== 'object' || depth > 4) return ''
  if (Array.isArray(r)) return r.slice(0, 50).map(x => resultText(x, depth + 1)).join('\n')
  const o = r as Record<string, unknown>
  if (typeof o.text === 'string') return resultText(o.text, depth + 1)
  if (o.content !== undefined) return resultText(o.content, depth + 1)
  return JSON.stringify(r).slice(0, 200_000)
}
// the ids in a result, by the fields that hold one: what the state then confirms (daemon/botSteps.ts), never shown as they are
export const idsIn = (text: string) => [...new Set([...text.matchAll(/\\*"(?:id|ws|tab|agent_tab|workspace|batch)\\*"\s*:\s*\\*"([\w-]{1,60})\\*"/g)].map(m => m[1]))].slice(0, 100)
export function stepEnd(s: BotStep, o: { failed: boolean; error?: unknown; text?: string; at: number }, state: StepState): BotStep {
  const ws = s.f?.ws
  const st = ws && !o.failed ? state.facts(ws) : {}
  const f: StepFacts = { ...s.f }
  if (PR_KEYS.includes(s.key)) Object.assign(f, st.pr && { pr: st.pr, ...(st.prState && { prState: st.prState }), ...(st.checks && { checks: st.checks }) })
  if ((s.key === 'diff' || s.key === 'ship') && st.files) Object.assign(f, { files: st.files, add: st.add, del: st.del })
  const exit = s.key === 'run' && /^\s*\{"exit":(\d{1,3})[,}]/.exec(o.text ?? '')?.[1]
  if (exit) f.exit = Number(exit)
  return fit({ ...s, end: o.at, how: o.failed ? 'failed' : 'ok', ...(o.failed && { why: whyOf(o.error) }), ...(Object.keys(f).length && { f }) })
}
// STEP_MAX at most: the facts go first, then the oldest delegates that are over, then the oldest; how many is said
export function fit(s: BotStep): BotStep {
  let to = s.to
  const cut = (i: number) => ((to = to!.filter((_, j) => j !== i)), (s = { ...s, to, more: (s.more ?? 0) + 1 }))
  while (to && to.length > TO_MAX) cut(Math.max(0, to.findIndex(x => x.out)))
  if (JSON.stringify(s).length > STEP_MAX) s = (({ f: _, ...rest }) => rest)(s)
  while (to?.length && JSON.stringify(s).length > STEP_MAX) cut(Math.max(0, to.findIndex(x => x.out)))
  return s
}
// how a step with no end stands once nothing more comes of it. restart: the daemon that ran it is gone
export const stepLeft = (s: BotStep, stopped: boolean, restart = false): BotStep => ({ ...s, how: stopped ? 'stopped' : 'unknown', ...(restart && { why: 'restart' as const }) })

// ---------- what the window says of them
export type StepView = DoingView & { projects?: { id: string; name: string }[]; bots?: Pick<BotView, 'id' | 'name' | 'state' | 'batches' | 'tasksHeld'>[]; flows?: Pick<FlowView, 'id' | 'status'>[] }
export const WHY_SAYS: Record<StepWhy, string> = { refused: 'it was refused', notFound: 'what it asked for isn’t there', timeout: 'it took too long', limit: 'a limit was reached', busy: 'it was busy', error: 'it ended in an error', restart: 'Laki restarted' }
// a line from before this: its action by its name alone
const oldKey = (m: Pick<AiMsg, 'text'>) => doingKey(m.text.split(' ')[0]) ?? 'other'
export const stepKey = (m: Pick<AiMsg, 'text' | 'step'>) => m.step?.key ?? oldKey(m)
// an action's words: as it goes on, or as it was once over (one that never ended keeps the first: it isn't known done)
export function stepWords(m: Pick<AiMsg, 'text' | 'step' | 'at'>, view: StepView): string {
  const s = m.step
  const key = stepKey(m)
  const done = !s || s.how === 'ok' || s.how === 'failed' || s.how === undefined && !!s.end
  if (!doingSays(key)) return done ? 'Used another tool' : 'Using another tool'
  // the PR it was about then, not the one its workspace has now
  const v = s?.f?.pr ? { ...view, workspaces: view.workspaces.map(w => (w.id === s.f!.ws ? { ...w, pr: { ...w.pr, number: s.f!.pr } as typeof w.pr } : w)) } : view
  return doingLine({ key, at: m.at, ...(s?.f?.ws && { ws: s.f.ws }) }, v, done)
}
export const MARKS: Record<StepHow | 'active' | 'old', [mark: string, words: string]> = { ok: ['✓', 'done'], failed: ['✕', 'failed'], stopped: ['–', 'stopped'], unknown: ['–', 'not known'], active: ['', 'at work'], old: ['–', ''] }
export const stepMark = (m: Pick<AiMsg, 'step'>): keyof typeof MARKS => (!m.step ? 'old' : (m.step.how ?? 'active'))
// after its words: failed, stopped, not known and why; a call whose backend says no end
export const stepSays = (s: BotStep | undefined) => (!s ? '' : s.how === 'failed' ? 'failed' : s.how === 'stopped' ? 'stopped' : s.how === 'unknown' ? (s.why === 'restart' ? 'not known: Laki restarted' : 'no result reported') : '')
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const lines = (o: { files?: number; add?: number; del?: number }) => (o.files ? `+${o.add ?? 0} −${o.del ?? 0} in ${plural(o.files, 'file')}` : '')
const nameOf = (list: { id: string; name?: string }[] | undefined, id?: string) => short(list?.find(x => x.id === id)?.name)
const PR_SAYS: Record<string, string> = { OPEN: 'open', MERGED: 'merged', CLOSED: 'closed' }
const CHECK_SAYS: Record<string, string> = { pass: 'its checks pass', fail: 'its checks fail', pending: 'its checks run', cancelled: 'its checks were cancelled' }
const DID: Record<string, string> = { run: 'Ran', files: 'Read', edit: 'Edited' }
// an opened step's lines. What's left out is counted, never shown
export function stepRows(m: Pick<AiMsg, 'step'>, view: StepView): string[] {
  const s = m.step
  if (!s) return ['No details kept']
  const f = s.f ?? {}
  const ws = nameOfWs(view.workspaces.find(x => x.id === f.ws))
  const project = nameOf(view.projects, f.project)
  return [
    s.say && `${DID[s.key] ?? 'Did'}: ${s.say}`,
    s.why && s.how === 'failed' && `Why: ${WHY_SAYS[s.why]}`,
    ws && `Workspace: ${ws}`,
    project && `Project: ${project}`,
    f.preset && `Agent: ${short(f.preset)}`,
    f.pr && `PR #${f.pr}${[f.prState && PR_SAYS[f.prState], f.checks && CHECK_SAYS[f.checks]].filter(Boolean).map(x => ` · ${x}`).join('')}`,
    lines(f) && `Changes: ${lines(f)}`,
    f.exit !== undefined && `Exit code: ${f.exit}`,
    s.lost && 'Started, not linked: Laki doesn’t know which one it was',
    s.more && `${s.more} more not listed`,
    s.how === 'unknown' && s.why !== 'restart' && 'No result reported',
    s.hid && `${s.hid} ${s.say || Object.keys(f).length ? 'more ' : ''}${s.hid === 1 ? 'field isn’t' : 'fields aren’t'} shown`,
  ].filter((x): x is string => !!x)
}
// a finished run of steps: how long from its first start to its last known end, how many, how many failed (workWords)
export function groupWork(list: Pick<AiMsg, 'at' | 'step'>[]): { ms?: number; steps: number; failed: number } {
  const end = Math.max(0, ...list.map(m => m.step?.end ?? 0))
  const ms = end - (list[0]?.at ?? 0)
  return { ...(end && ms > 0 && { ms }), steps: list.length, failed: list.filter(m => m.step?.how === 'failed').length }
}
export const failedWords = (n: number) => (n ? ` · ${n} failed` : '')

// who a step gave work to, as they stand: live from the view while there's no end kept, then what was kept
export type DelegateLine = { name: string; says: string; more: string[]; live?: number /* at work since */; state: 'work' | 'asks' | 'wait' | StepOut['how']; took?: number; ws?: string; tab?: string }
const OUT_SAYS: Record<StepOut['how'], string> = { done: 'done', failed: 'failed', stopped: 'stopped', gone: 'no longer there', unknown: 'not known' }
export function delegateLine(d: StepTo, view: StepView, own?: string): DelegateLine {
  const w = d.ws ? view.workspaces.find(x => x.id === d.ws) : undefined
  const t = view.tabs.find(x => (d.tab ? x.id === d.tab : !!d.ws && x.workspace === d.ws && x.kind === 'agent'))
  const bot = d.bot ? view.bots?.find(x => x.id === d.bot) : undefined
  const batch = d.kind === 'batch' ? view.bots?.flatMap(b => b.batches ?? []).find(b => b.id === d.id) : undefined
  const flow = d.kind === 'flow' ? view.flows?.find(f => f.id === d.id) : undefined
  const name =
    d.kind === 'bot' ? short(bot?.name) || 'Another bot'
    : d.kind === 'batch' ? short(batch?.title) || 'A batch'
    : d.kind === 'flow' ? `A workflow${w ? ` in ${nameOfWs(w)}` : ''}`
    : [nameOfWs(w), short(t?.name)].filter(Boolean).join(' / ') || 'An agent'
  const at = { ...(w && { ws: w.id }), ...(t && { tab: t.id }) }
  const pr = d.out?.pr ?? (d.kind === 'tab' ? w?.pr?.number : undefined)
  const more = [lines(d.out ?? {}), pr && `PR #${pr}`, d.out?.check && `Done check ${d.out.check}`].filter((x): x is string => !!x)
  const line = (state: DelegateLine['state'], says: string, live?: number): DelegateLine => ({ name, says, more, state, ...(live && { live }), ...at })
  if (d.out) return { ...line(d.out.how, OUT_SAYS[d.out.how]), ...(d.out.at > d.at && { took: d.out.at - d.at }) }
  const held = bot?.tasksHeld?.filter(k => k.bot && k.bot === own && Math.abs(k.at - d.at) < 60e3) // A131: this message waits for its spend or plan
  if (held?.length) return line('wait', `waits: ${held[0].words}`)
  if (d.kind === 'bot') return bot ? (bot.state === 'working' ? line('work', 'working', d.at) : bot.state === 'asks' ? line('asks', 'asks you') : line('wait', 'not at work')) : line('unknown', OUT_SAYS.unknown)
  if (d.kind === 'batch') return !batch ? line('unknown', OUT_SAYS.unknown) : batch.status === 'proposed' ? line('asks', 'asks you') : batch.status === 'held' ? line('asks', 'held') : batch.status === 'done' || batch.status === 'failed' ? line(batch.status, batch.status) : batch.status === 'cancelled' ? line('stopped', 'stopped') : line('work', 'working', d.at)
  if (d.kind === 'flow') return !flow ? line('unknown', OUT_SAYS.unknown) : flow.status === 'waiting' || flow.status === 'paused' ? line('asks', flow.status) : flow.status === 'done' || flow.status === 'failed' || flow.status === 'stopped' ? line(flow.status, flow.status) : line('work', 'working', d.at)
  if (!t) return w && !d.tab ? line('wait', 'no agent in it') : line('unknown', OUT_SAYS.unknown)
  if (t.status === 'waiting') return line('asks', 'asks you')
  if (t.status === 'running') return line('work', 'working', t.runAt ?? d.at)
  return line('wait', t.follows?.some(f => f.state === 'queued') ? 'its message waits' : 'not at work')
}
export const STEP_DEPTH = 3 // a bot's steps under a bot's step, at most
