// A17: laki consult (laki_consult, tabConsult): one question to another agent, its one answer back, no tab and no chat
// kept. aiOnce on that agent's profile (claude -p, codex exec, an ACP agent's one turn) in the workspace's folder, read
// only (claude's Read, Grep and Glob; codex with no shell; an ACP agent with no MCP server), S27: in the wrapper sandbox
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
import { type ConsultRecord, HOME_ACCOUNT, type Preset, type Workspace } from '../shared/types.ts'
import { accountNamed } from './accounts.ts'
import { aiOnce } from './ai.ts'
import { broadcast, findWs, log, modelCheck, presetNamed, presets } from './core.ts'
import { dir } from './dir.ts'
import { redact } from './share.ts'

const CONSULTS = 50
const AGENTS = ['claude', 'codex', 'grok', 'gemini', 'opencode'] as const
const ANSWER_MAX = 20_000
const SYSTEM = "Another coding agent in Laki asks you one question about the code in this folder. Answer it in full, plainly, in one reply: what you found, where (file:line), what you'd do. You may read files; change nothing. There is no follow-up."
const fileOf = (ws: string) => join(dir, 'consults', `${ws.replace(/[^\w.-]/g, '_')}.json`)
export const consultList = (p: { ws?: unknown }) => (readJson<ConsultRecord[]>(fileOf(findWs(String(p.ws ?? '')).id)) ?? []).slice().reverse()

export async function tabConsult(p: { ws?: unknown; preset?: unknown; model?: unknown; effort?: unknown; prompt?: unknown; schema?: unknown; parentTab?: string; signal?: AbortSignal }) {
  const ws = findWs(String(p.ws ?? ''))
  if (ws.archived) throw new Error(`${ws.name ?? ws.id} is archived: restore it first`)
  if (ws.host) throw new Error(`${ws.name ?? ws.id} runs on an SSH host: consult an agent there with laki ask`)
  const prompt = typeof p.prompt === 'string' ? p.prompt.trim() : ''
  if (!prompt) throw new Error('what to ask (prompt)')
  const schema = p.schema === undefined ? undefined : schemaGiven(typeof p.schema === 'string' ? p.schema : JSON.stringify(p.schema))
  const name = typeof p.preset === 'string' && p.preset.trim() ? p.preset.trim() : 'claude'
  const pre: Preset | undefined = presetNamed(name) ?? presets().find(x => x.agent === name)
  const agent = (pre?.agent ?? name) as (typeof AGENTS)[number]
  if (!AGENTS.includes(agent)) throw new Error(`consult: ${AGENTS.join(', ')} or a profile of theirs`)
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
  const model = str(p.model, 100) ?? pre?.model?.trim() ?? undefined
  const effort = str(p.effort, 20) ?? pre?.effort
  modelCheck(agent, model) // a name, never a flag (as a tab's)
  const rec: ConsultRecord = { id: randomUUID().slice(0, 8), ws: ws.id, ...(p.parentTab && { parentTab: p.parentTab }), preset: pre?.name ?? agent, model: model ?? '', prompt: prompt.slice(0, 300), answer: '', ms: 0, at: Date.now(), ok: false }
  // one turn: its answer, a key it read in a file redacted (never kept, nor handed on); cut to ANSWER_MAX as it's kept,
  // after --schema's check (a long JSON answer whole)
  const once = async (text: string) => redact(await aiOnce({ prompt: text, system: SYSTEM, ask: `consult: ${prompt.slice(0, 80)}`, cwd: ws.path, read: true, box: ws, preset: { ...(pre ?? { name: agent, agent }), agent, ...(model && { model }), ...(effort && { effort }) } as Preset & { agent: typeof agent }, name: `Consult · ${pre?.name ?? agent}`, signal: p.signal, onCall: c => Object.assign(rec, { model: c.model, ms: rec.ms + c.ms, ...(c.cost !== undefined && { cost: (rec.cost ?? 0) + c.cost }) }) /* --schema's follow-up: both calls' */ }))
  try {
    // --schema: JSON that matches it, one follow-up naming what didn't (shared/jsonSchema.ts; a one-off each: the question again)
    const j = schema ? await askJson(once, prompt, schema, true) : undefined
    rec.answer = (j ? j.answer : await once(prompt)).slice(0, ANSWER_MAX)
    rec.ok = true
    return { id: rec.id, answer: rec.answer, model: rec.model, ms: rec.ms, ...(rec.cost !== undefined && { cost: rec.cost }), ...(j && { json: j.value, errors: j.errors, tries: j.tries, ...(j.first && { first: j.first }) }) }
  } catch (e) {
    rec.error = (e as Error).message.slice(0, 300)
    throw e
  } finally {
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
