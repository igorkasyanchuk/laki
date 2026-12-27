// A17: laki consult (laki_consult, tabConsult): one question to another agent, its one answer back, no tab and no chat
// kept. aiOnce on that agent's profile (claude -p, codex exec, an ACP agent's one turn) in the workspace's folder, read
// only (claude's Read, Grep and Glob; codex with no shell; an ACP agent with no MCP server; Cursor in its ask mode: cursorAsk.ts), S27: in the wrapper sandbox
// (wrapBox.ts consultBox: that workspace and its git read, no other's, nothing of Laki's data folder or SECRET_HOME;
// none on this computer: a sandboxed caller's refused, rpcGates' boxNo), its process group gone as it answers, fails or
// is stopped (the caller gone: main.ts' gone). Its answer redacted (share.ts), kept in <data>/consults/<ws>.json (0600,
// the newest CONSULTS) for Info's Consultations, a consult event to the windows; an agent lists its own workspace's
// only (rpcGates' OWN_READS). main.ts asks the user first for another workspace's (crossAsk), as a send
// ponytail: agy (gemini) runs its own shell and file tools as its settings allow (aiAcp.ts): read only there only when
// its settings ask (then refused); Laki can't turn them off over ACP
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { askJson, schemaGiven } from '../shared/jsonSchema.ts'
import { type AiCall, type ConsultRecord, HOME_ACCOUNT, type Preset, type Workspace } from '../shared/types.ts'
import { CONSULT_AGENTS } from '../shared/workflow.ts'
import { accountNamed } from './accounts.ts'
import { aiOnce, type Progress } from './ai.ts'
import { codexWebOff, NO_WEB_OFF, probesReady } from './agentCli.ts'
import { broadcast, findWs, log, modelCheck, presetNamed, presets } from './core.ts'
import { cursorAsk } from './cursorAsk.ts'
import { dir } from './dir.ts'
import { redact } from './share.ts'

const CONSULTS = 50
const ANSWER_MAX = 20_000
const SYSTEM = "Another coding agent in Laki asks you one question about the code in this folder. Answer it in full, plainly, in one reply: what you found, where (file:line), what you'd do. You may read files; change nothing. There is no follow-up."
const fileOf = (ws: string) => join(dir, 'consults', `${ws.replace(/[^\w.-]/g, '_')}.json`)
// X38: the ones at work, by id: what they did so far (consult.progress to the windows, consultProgress to laki consult's
// line by its key), Stop's controller. ponytail: in memory: a restart ends them anyway
type Live = { rec: ConsultRecord; key?: string; step: string; file?: string; files: Set<string>; stop: AbortController; told: number }
const live = new Map<string, Live>()
const liveRec = (l: Live): ConsultRecord => ({ ...l.rec, live: true, ms: Date.now() - l.rec.at, files: l.files.size, step: l.file ? `${l.step} ${l.file}` : l.step })
export const consultList = (p: { ws?: unknown }) => {
  const ws = findWs(String(p.ws ?? '')).id
  return [...[...live.values()].filter(l => l.rec.ws === ws).map(liveRec), ...(readJson<ConsultRecord[]>(fileOf(ws)) ?? []).slice().reverse()]
}
export const consultProgress = (p: { key?: unknown }) => (l => (l ? { step: l.step, ...(l.file && { file: l.file }), files: l.files.size, ms: Date.now() - l.rec.at } : { done: true as const }))([...live.values()].find(x => typeof p.key === 'string' && x.key === p.key))
export function consultStop(p: { id?: unknown }) {
  const l = live.get(String(p.id))
  if (!l) throw new Error('that consult has ended')
  l.stop.abort()
  return { ok: true }
}

export async function tabConsult(p: { ws?: unknown; preset?: unknown; model?: unknown; effort?: unknown; prompt?: unknown; schema?: unknown; parentTab?: string; signal?: AbortSignal; web?: unknown /* C45: 'off': codex's web search off for this one */; progressKey?: unknown /* X38: laki consult's, its line on stderr */ }) {
  const ws = findWs(String(p.ws ?? ''))
  if (ws.archived) throw new Error(`${ws.name ?? ws.id} is archived: restore it first`)
  if (ws.host) throw new Error(`${ws.name ?? ws.id} runs on an SSH host: consult an agent there with laki ask`)
  const prompt = typeof p.prompt === 'string' ? p.prompt.trim() : ''
  if (!prompt) throw new Error('what to ask (prompt)')
  const schema = p.schema === undefined ? undefined : schemaGiven(typeof p.schema === 'string' ? p.schema : JSON.stringify(p.schema))
  const name = typeof p.preset === 'string' && p.preset.trim() ? p.preset.trim() : 'claude'
  const pre: Preset | undefined = presetNamed(name) ?? presets().find(x => x.agent === name)
  const agent = (pre?.agent ?? name) as (typeof CONSULT_AGENTS)[number]
  if (!CONSULT_AGENTS.includes(agent)) throw new Error(`consult: ${CONSULT_AGENTS.join(', ')} or a profile of theirs`)
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
  const model = str(p.model, 100) ?? pre?.model?.trim() ?? undefined
  const effort = str(p.effort, 20) ?? pre?.effort
  if (p.web === 'off' && agent !== 'codex') throw new Error(`web search off: codex's alone, not ${agent}'s`)
  if (p.web === 'off') await probesReady()
  const web = p.web === 'off' ? codexWebOff() : undefined
  if (p.web === 'off' && !web) throw new Error(NO_WEB_OFF)
  modelCheck(agent, model) // a name, never a flag (as a tab's)
  const rec: ConsultRecord = { id: randomUUID().slice(0, 8), ...(web && { web: 'off' as const }), ws: ws.id, ...(p.parentTab && { parentTab: p.parentTab }), preset: pre?.name ?? agent, model: model ?? '', prompt: prompt.slice(0, 300), answer: '', ms: 0, at: Date.now(), ok: false }
  // one turn: its answer, a key it read in a file redacted (never kept, nor handed on); cut to ANSWER_MAX as it's kept,
  // after --schema's check (a long JSON answer whole)
  const onCall = (c: AiCall) => void Object.assign(rec, { model: c.model, ms: rec.ms + c.ms, ...(c.cost !== undefined && { cost: (rec.cost ?? 0) + c.cost }) }) // --schema's follow-up: both calls'
  const how = { system: SYSTEM, ask: `consult: ${prompt.slice(0, 80)}`, cwd: ws.path, box: ws, onCall }
  const once = async (text: string) => redact(agent === 'cursor' ? await cursorAsk({ ...how, prompt: text, preset: pre ?? { name: agent, agent }, model, signal }) : await aiOnce({ ...how, prompt: text, read: true, ...(web && { web }), preset: { ...(pre ?? { name: agent, agent }), agent, ...(model && { model }), ...(effort && { effort }) } as Preset & { agent: typeof agent }, name: `Consult · ${pre?.name ?? agent}`, signal, onProgress }))
  const l: Live = { rec, ...(typeof p.progressKey === 'string' && p.progressKey && { key: p.progressKey.slice(0, 64) }), step: 'starting', files: new Set(), stop: new AbortController(), told: 0 }
  live.set(rec.id, l)
  const tell = (force = false) => (force || Date.now() - l.told > 500) && ((l.told = Date.now()), broadcast({ ev: 'consult.progress', ws: ws.id, id: rec.id, step: l.step, ...(l.file && { file: l.file }), files: l.files.size, ms: Date.now() - rec.at }))
  const beat = setInterval(() => tell(true), 5000) // nothing said by its agent (an ACP one's, a long think): its seconds still
  beat.unref()
  tell(true)
  const signal = p.signal ? AbortSignal.any([p.signal, l.stop.signal]) : l.stop.signal
  const onProgress = (x: Progress) => ((l.step = x.step), (l.file = x.file), x.file && l.files.size < 500 && l.files.add(x.file), tell())
  try {
    // --schema: JSON that matches it, one follow-up naming what didn't (shared/jsonSchema.ts; a one-off each: the question again)
    const j = schema ? await askJson(once, prompt, schema, true) : undefined
    rec.answer = (j ? j.answer : await once(prompt)).slice(0, ANSWER_MAX)
    if (j) rec.schema = { tries: j.tries, failed: j.errors.length } // A80: an answer that never matched is no plain success
    rec.ok = true
    return { id: rec.id, answer: rec.answer, model: rec.model, ms: rec.ms, ...(rec.cost !== undefined && { cost: rec.cost }), ...(j && { json: j.value, errors: j.errors, tries: j.tries, ...(j.first && { first: j.first }) }) }
  } catch (e) {
    rec.error = (e as Error).message.slice(0, 300)
    throw e
  } finally {
    clearInterval(beat)
    live.delete(rec.id)
    if (l.stop.signal.aborted && !rec.ok) rec.error = 'stopped'
    keep(rec)
  }
}
// S50: Settings' Test of a claude account's sign-in in the sandbox: one short answer from claude as a consult runs it, in
// an empty folder of its own; an error says what to do (claudeSignIn.ts signInHelp). Yours alone (gates.ts), at your click
export async function tokenTest(p: { account?: unknown }) {
  const account = String(p.account ?? '')
  if (account !== HOME_ACCOUNT && accountNamed(account)?.agent !== 'claude') throw new Error(`no claude account ${account}`)
  const path = join(dir, `token-test-${randomUUID().slice(0, 8)}`)
  mkdirSync(path, { recursive: true, mode: 0o700 })
  const at = Date.now()
  try {
    await aiOnce({ prompt: 'Reply with the one word ok.', system: 'Answer with one word.', ask: "Test a claude account's sandbox sign-in", cwd: path, read: true, box: { id: 'token-test', project: '', path } as Workspace, preset: { name: 'claude', agent: 'claude', account, model: 'haiku' }, name: 'Sign-in test · claude', signal: AbortSignal.timeout(60_000) })
  } finally {
    rmSync(path, { recursive: true, force: true })
  }
  return { ok: true as const, ms: Date.now() - at }
}
function keep(rec: ConsultRecord) {
  try {
    mkdirSync(join(dir, 'consults'), { recursive: true, mode: 0o700 })
    const list = [...(readJson<ConsultRecord[]>(fileOf(rec.ws)) ?? []), rec].slice(-CONSULTS)
    writeAtomic(fileOf(rec.ws), JSON.stringify(list), 0o600)
    broadcast({ ev: 'consult', ws: rec.ws, id: rec.id })
  } catch (e) {
    log(`consult ${rec.id}: not kept: ${(e as Error).message}`)
  }
}
