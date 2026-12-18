// a workflow's js: and matches tests (workflow.ts' case, if/else): in a worker of their own
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { clip } from './flowSchema.ts'
import { holds } from '../shared/workflow.ts'

// a case's js: branch: a JS expression over the run's variables (vars, num(name): NaN when it's empty, json(name)), 200
// ms at most; one that throws stops the run on that block (Try again or Stop), saying why. Run in a worker
// (flowEvalWorker.ts: no env, none of the daemon's memory), one kept for every run's, one question in it at a time (jsQ,
// first come first asked): past JS_KILL (or out of memory) that one fails alone, the worker is terminated (a loop vm's
// timeout didn't end) and the next question starts another; the ones queued behind it never shared its worker
// holds; a matches test in the js: worker (flowEvalWorker.ts kind 'regex', 200 ms there: a pattern that backtracks for
// ever, (a+)+$, ends in its thread, never holding up the daemon's), so a Promise then; every other test at once
export function held(v: string, test: string | undefined, want: string): boolean | Promise<boolean> {
  if (test !== 'matches') return holds(v, test, want)
  return inWorker({ kind: 'regex', v, want }).catch(e => Promise.reject(new Error(`matches "${clip(want, 60)}": ${(e as Error).message}`)))
}
const JS_KILL = 400 // vm's own 200 ms inside, then the worker's end
type JsWorker = { w: Worker; ready: Promise<void>; waits: Map<number, { ok: (v: boolean) => void; no: (e: Error) => void }> }
let jsW: JsWorker | undefined
let jsN = 0
function evalWorker(): JsWorker {
  if (jsW) return jsW
  const here = dirname(fileURLToPath(import.meta.url))
  const file = [join(here, 'flowEvalWorker.js'), join(here, '../flowEvalWorker.js'), join(here, 'flowEvalWorker.ts')].find(f => existsSync(f))
  if (!file) throw new Error('js: its worker (flowEvalWorker) not found')
  const w = new Worker(file, { env: {}, resourceLimits: { maxOldGenerationSizeMb: 64 } })
  w.unref() // never what keeps the daemon up
  const me: JsWorker = { w, ready: new Promise((ok, no) => (w.once('online', () => ok()), w.once('error', no), w.once('exit', () => no(new Error('its worker ended'))))), waits: new Map() }
  me.ready.catch(() => {}) // js() says it, when one waits
  const end = (why: string) => {
    if (jsW === me) jsW = undefined
    for (const x of me.waits.values()) x.no(new Error(why))
    me.waits.clear()
  }
  w.on('message', (m: { id: number; ok: boolean; result?: boolean; error?: string }) => (x => x && (me.waits.delete(m.id), m.ok ? x.ok(!!m.result) : x.no(new Error(m.error))))(me.waits.get(m.id)))
  w.once('error', e => end((e as NodeJS.ErrnoException).code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'it used too much memory' : (e as Error).message))
  w.once('exit', () => end('its worker ended'))
  return (jsW = me)
}
// one question for the worker (a js: expression, or a matches test's regex): its answer, or why not; asked after the
// one before it has its answer (its time starts as it's asked, not as it waits)
type Ask = { expr: string; vars: Record<string, string> } | { kind: 'regex'; v: string; want: string }
let jsQ: Promise<unknown> = Promise.resolve()
function inWorker(m: Ask): Promise<boolean> {
  const turn = jsQ.then(() => asked(m))
  jsQ = turn.catch(() => {})
  return turn
}
async function asked(m: Ask): Promise<boolean> {
  const me = evalWorker()
  await me.ready // its start isn't the expression's time
  if (jsW !== me) throw new Error('its worker ended') // meanwhile (another's overrun)
  const id = ++jsN
  return new Promise<boolean>((ok, no) => {
    const t = setTimeout(() => (no(new Error('Script execution timed out after 200ms')), me.waits.delete(id), jsW === me && (jsW = undefined), void me.w.terminate()), JS_KILL)
    t.unref() // W22: never what keeps the daemon (or a test) up // the next call: a new worker, never this one ending
    me.waits.set(id, { ok: v => (clearTimeout(t), ok(v)), no: e => (clearTimeout(t), no(e)) })
    me.w.postMessage({ id, ...m })
  })
}
export const js = (expr: string, vars: Record<string, string>) => inWorker({ expr, vars: { ...vars } }).catch(e => Promise.reject(new Error(`js: ${clip(expr, 60)}: ${(e as Error).message}`)))
