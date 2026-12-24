// A workflow's requests (workflow.ts runs them; the inspector's Test sends one alone: flowTest): an AI call, an AI
// decision, a webhook. Each *Send checks its block first (what's wrong throws: the run asks you), then gives what sends it
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { readCapped } from '../shared/conn.ts'
import { apiQuestions, type Block, blockName, DECIDE_MODELS, fill, jsonFill, outAsk, SURE } from '../shared/workflow.ts'
import { aiComplete, aiDecide } from './ai.ts'
import { within } from './core.ts'
import { ANSWER_MAX, clip, LOG_DETAIL, typedSend } from './flowSchema.ts'
import { fetchPublic, localUrl, refuseOwnPort } from './netAddr.ts'

// what a request gave: its exit and why, the variables it sets, the text out: reads, what a decision isn't sure of
export type Got = { exit: string; why: string; vars: Record<string, string>; text?: string; unsure?: string[]; cost?: number; guess?: number } // cost: the call's (USD), the run's r.cost; guess: its models' with no price, the budget's alone (A88)
// stop: the run's stop alone, for what waits on you (W61: a bot's question): the block's timeout isn't counted then
export type Send = (signal: AbortSignal, say: (line: string, detail?: string) => void, stop?: AbortSignal) => Promise<Got>

export const CALL_TIMEOUT = 2 // an AI call's or a webhook's
const BODY_MAX = 10 << 20 // a webhook's file
export const why = (e: unknown, min: number) => ((e as Error).name === 'TimeoutError' ? `nothing after ${min} min` : (e as Error).message)

// an AI call: the prompt (and out:'s ask) to OpenRouter, its answer as {{steps.<id>.answer}}
export function llmSend(b: Block, vars: Record<string, string>, ask: string, f: (text: string, vars: Record<string, string>) => string = fill): Send { // f: a run's dataFill (W1); Test's: as typed
  const prompt = [f(b.text ?? '', vars), !b.schema && b.out?.length && outAsk(b.out)].filter(Boolean).join('\n\n')
  return async (signal, say) => {
    say(`${blockName(b)}: asks ${b.model || 'Settings › AI’s model'}`, prompt)
    const call = async (prompt: string) => {
      const a = await aiComplete({ model: b.model, prompt, system: b.system && f(b.system, vars), temperature: b.temperature, json: b.schema ? b.schema.type === 'object' : (b.json ?? !!b.out?.length), signal, ask, from: 'workflows' }) // JSON mode answers with an object only
      say(`${a.model} answered${a.cost ? ` ($${a.cost.toFixed(4)})` : ''}`, a.text)
      return a
    }
    if (b.schema) return typedSend(b, prompt, true, call, say, e => why(e, b.timeout ?? CALL_TIMEOUT))
    const a = await call(prompt)
    return { exit: 'ok', why: `${a.model}: “${clip(a.text, 80)}”`, vars: { [`steps.${b.id}.answer`]: a.text.slice(-ANSWER_MAX) }, text: a.text, cost: a.cost }
  }
}

// an AI decision: the state (its template filled, JSON's values escaped; else what the block before gave) and the
// questions to the Decisions API. Each answer is steps.<id>.<name> (yes/no, the option, the level's number) with .p,
// .confidence and .score; one under sure is left to you (unsure)
export function decideSend(b: Block, vars: Record<string, string>, before: string, ask: string): Send {
  const text = b.text?.trim() ? jsonFill(b.text, vars) : before
  let st: unknown = text
  let words = false // a template that isn't JSON once filled (an unknown {{var}}): sent as words, and said
  try {
    st = JSON.parse(text)
  } catch {
    words = /^\s*[[{]/.test(text)
  }
  const model = b.model || DECIDE_MODELS[0].id
  const qs = b.qs ?? []
  const sure = b.sure ?? SURE
  return async (signal, say) => {
    say(`${blockName(b)}: asks ${model} ${qs.map(q => q.name).join(', ')}${words ? ' (its state isn’t JSON: sent as words)' : ''}`, clip(text, LOG_DETAIL))
    const a = await aiDecide({ model, state: st, questions: apiQuestions(qs), signal, ask })
    const got: Record<string, string> = { [`steps.${b.id}.answers`]: JSON.stringify(a.answers) }
    const unsure: string[] = []
    const said: string[] = []
    for (const q of qs) {
      const x = a.answers[q.name]
      if (!x) throw new Error(`${a.model} gave no answer to ${q.name}`)
      const k = `steps.${b.id}.${q.name}`
      const pct = (n: number) => `${Math.round(n * 100)}%`
      if (q.type === 'yes/no') {
        const p = Number(x.noul)
        got[k] = p >= sure ? 'yes' : p <= 1 - sure ? 'no' : ''
        got[`${k}.p`] = String(p)
        said.push(`${q.name}: ${got[k] || '?'} (yes ${pct(p)})`)
      } else {
        const conf = Number(x.confidence ?? 1)
        const level = q.type === 'score' ? Math.round(Number(x.score)) : -1
        const bad = q.type === 'score' ? !q.opts[level] : !q.opts.some(o => o.label === x.choice) // not one it could be: yours
        got[k] = q.type === 'choice' ? String(x.choice ?? '') : String(level)
        got[`${k}.confidence`] = String(conf)
        got[`${k}.p`] = String(x.probabilities?.[got[k]] ?? conf)
        if (q.type === 'score') (got[`${k}.score`] = String(x.score)), (got[`${k}.level`] = q.opts[level]?.text ?? '')
        if (conf < sure || bad) got[k] = ''
        said.push(`${q.name}: ${got[k] === '' ? '?' : q.type === 'score' ? `${got[`${k}.score`]} (${q.opts[level]?.text ?? level})` : got[k]}, ${pct(conf)} sure`)
      }
      if (got[k] === '') unsure.push(q.name)
    }
    say(`${a.model} decided${a.cost ? ` ($${a.cost.toFixed(5)})` : ''}`, said.join('\n'))
    // routed: the way its question's answer names (one it isn't sure of: yours, once you settle it)
    return { exit: b.route ? got[`steps.${b.id}.${b.route}`] || 'ok' : 'ok', why: said.join(' · '), vars: got, unsure, cost: a.cost }
  }
}

// a webhook: its URL, headers and body filled ({{env.NAME}} too: Settings' and the project's env, never kept in the
// run), a JSON body's values escaped; or a file of the workspace (root); or the run's variables as JSON. dry: what a
// dry run says instead
const TYPES: Record<string, string> = { json: 'application/json', html: 'text/html', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', xml: 'application/xml', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', zip: 'application/zip' }
const TRIES = 3 // a webhook's: again after a 429 or a 5xx, or no answer at all
export function hookSend(b: Block, vars: Record<string, string>, envs: Record<string, string>, root: string | undefined, all: Record<string, string>, key?: string /* W50: this order's: one the block sets wins */): Send & { dry: string } {
  const env = Object.fromEntries(Object.entries(envs).map(([k, v]) => [`env.${k}`, String(v)]))
  const masked = Object.fromEntries(Object.keys(env).map(k => [k, '••••']))
  // a value after the ? is encoded (an answer's & or # stays in its parameter); before it, as it is (a URL a step gave)
  const tpl = b.url ?? ''
  const q0 = tpl.indexOf('?')
  const enc = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, encodeURIComponent(v)]))
  const urlOf = (e: Record<string, string>) => (q0 < 0 ? fill(tpl, { ...vars, ...e }) : `${fill(tpl.slice(0, q0), { ...vars, ...e })}?${fill(tpl.slice(q0 + 1), { ...enc, ...e })}`).trim()
  const url = urlOf(env)
  if (!/^https?:\/\/\S+$/i.test(url)) throw new Error(`${b.url}: not an http(s) URL`)
  // what it sends holds env's secrets and the run's answers: plain http only to this Mac (a relay of yours, tests')
  if (!/^(https:|http:\/\/(127\.0\.0\.1|localhost|\[::1\])([:/?#]|$))/i.test(url)) throw new Error(`${b.url}: an https URL (http only to this Mac)`)
  const method = b.method ?? 'POST'
  const headers: Record<string, string> = {}
  for (const h of b.headers ?? []) {
    const i = h.indexOf(':')
    headers[h.slice(0, i).trim().toLowerCase()] = fill(h.slice(i + 1).trim(), { ...vars, ...env })
  }
  let body: string | Blob | undefined
  let shown: string | undefined // the body as the log has it: never a secret
  let type = 'application/json'
  if (method !== 'GET') {
    if (b.from) {
      if (!root) throw new Error('a file body needs a workspace')
      const top = realpathSync(root)
      const src = resolve(root, fill(b.from, vars).trim())
      if (!existsSync(src) || !within(top, realpathSync(src)) || !statSync(src).isFile()) throw new Error(`${b.from}: no such file in the workspace`)
      if (statSync(src).size > BODY_MAX) throw new Error(`${b.from}: over 10 MB`)
      body = new Blob([readFileSync(src)])
      type = TYPES[src.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'
    } else if (b.text?.trim()) {
      body = jsonFill(b.text, { ...vars, ...env })
      shown = jsonFill(b.text, { ...vars, ...masked })
      type = /^\s*[[{]/.test(b.text) ? 'application/json' : 'text/plain; charset=utf-8'
    } else body = shown = JSON.stringify(all)
    headers['content-type'] ??= type
    if (key) headers['idempotency-key'] ??= key
  }
  const send: Send = async (signal, say) => {
    say(`${blockName(b)}: ${method} ${urlOf(masked).replace(/\?.*$/, '?…')}`, body instanceof Blob ? `(${b.from}, ${body.size} bytes)` : shown)
    refuseOwnPort(url) // S16: never Laki's own (its API, the proxy, inbound webhooks, a share)
    for (let n = 1; ; n++) {
      let res: Response | undefined
      try {
        // a 3xx is its answer: the body and headers go nowhere else. A name: by the address it resolves to, never this
        // Mac's, the LAN's or a cloud's metadata (fetchPublic); plain fetch only to a URL naming this Mac itself
        res = localUrl(url) ? await fetch(url, { method, headers, body, signal, redirect: 'manual' }) : await fetchPublic(url, { method, headers, body, signal })
      } catch (e) {
        if (signal.aborted || n >= TRIES) throw e
      }
      if (res && (n >= TRIES || (res.status !== 429 && res.status < 500))) {
        const text = (await readCapped(res, ANSWER_MAX)).text // the rest isn't read
        if (text.trim()) say(`${blockName(b)}: ${res.status}`, text)
        return { exit: res.ok ? 'ok' : 'error', why: `${res.status} ${res.statusText}`.trim(), vars: { [`steps.${b.id}.status`]: String(res.status), [`steps.${b.id}.output`]: text }, text }
      }
      // Retry-After's seconds (30 at most), else 2 s, then 6 s
      const after = Math.min(30, Number(res?.headers.get('retry-after')) || 2 * 3 ** (n - 1))
      await res?.body?.cancel().catch(() => {}) // its socket back
      say(`${blockName(b)}: ${res ? res.status : 'no answer'}, again in ${after} s`)
      await new Promise<void>((ok, fail) => {
        const stop = () => (clearTimeout(t), fail(signal.reason))
        const t = setTimeout(() => (signal.removeEventListener('abort', stop), ok()), after * 1000)
        signal.addEventListener('abort', stop, { once: true })
      })
    }
  }
  return Object.assign(send, { dry: `dry run: would ${method} ${new URL(url).origin}` })
}
