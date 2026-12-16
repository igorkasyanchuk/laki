// F18: Apple's on-device model for Laki AI's quick asks (aiOnce's fast: Explain, Read out, Improve prompt, Prompt blame, a
// bot's Dispatch), when you turn it on (Settings › AI): free, offline. native/laki-model.swift beside the app's binary
// (after-pack.cjs), one JSON request and answer an ask, kept warm between them; no tools. Off a Mac, or a build without it:
// no such choice
import { execFile, spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { keptEnv } from '../shared/env.ts'
import { appOf } from '../shared/helper.ts'
import { own } from './resources.ts'

const STATES = ['ready', 'unsupported', 'disabled', 'downloading'] as const
export type AppleState = (typeof STATES)[number]
// why it can't answer, in words (a status, or an error's code)
export const APPLE_WHY: Record<string, string> = {
  unsupported: 'needs macOS 26 and a Mac with Apple Intelligence',
  disabled: 'Apple Intelligence is off: System Settings › Apple Intelligence & Siri',
  downloading: 'macOS is still downloading its model',
  long: 'too long for the model on this Mac',
  refused: "Apple's model won't answer this",
}
// characters in all, from its context (tokens, the answer's too; 0 or none said: an older macOS, a model not there yet).
// A denser text than that says long itself
export const appleMax = (context?: number) => Math.max(8000, Math.floor((context || 0) * 2.5))

export function appleBin(platform: NodeJS.Platform = process.platform, exe = process.execPath) {
  if (platform !== 'darwin') return
  const p = process.env.LAKI_APPLE_MODEL ?? (app => app && `${app}/Contents/MacOS/laki-model`)(appOf(exe)) // the variable: the tests' fake
  return p && existsSync(p) ? p : undefined
}
function run(bin: string, req: object, ms: number, signal?: AbortSignal) {
  return new Promise<Record<string, unknown>>((ok, no) => {
    const c = execFile(bin, [], { timeout: ms, killSignal: 'SIGKILL', maxBuffer: 1 << 20, env: keptEnv(process.env), ...(signal && { signal }) }, (e, out) => {
      let j: unknown
      try {
        j = JSON.parse(out)
      } catch {}
      if (signal?.aborted) return no(new Error('stopped'))
      if (j && typeof j === 'object' && !Array.isArray(j)) return ok(j as Record<string, unknown>)
      no(new Error(e?.killed ? `no answer in ${Math.round(ms / 1000)} s` : "its answer can't be read"))
    })
    c.stdin?.on('error', () => {}) // gone before it read: its exit says so
    c.stdin?.end(JSON.stringify(req))
  })
}
// F25: the same one kept running (--serve: a request a line, an answer a line), so an ask needn't wait for it to start; it
// ends by itself after 5 minutes with none, or with this daemon (its stdin ends). One ask at a time, in their order. One
// that ends in an ask's middle is started again, once; one that can't serve (an older build, a fake that answers one line
// and ends) is asked the old way, a process each, from then on
type Reply = Record<string, unknown>
type Warm = { bin: string; gone?: true; answered: number; ask: (req: object, ms: number, signal?: AbortSignal) => Promise<Reply> }
class Gone extends Error {}
const single = new Map<string, number>() // the builds that can't, by path and time, and since when: tried again after SINGLE_MS (it may have been a busy Mac)
const SINGLE_MS = 30 * 60_000
const alone = (bin: string) => Date.now() - (single.get(buildOf(bin)) ?? -Infinity) < SINGLE_MS
const HELLO_MS = 5000
const buildOf = (bin: string) => `${bin}|${statSync(bin, { throwIfNoEntry: false })?.mtimeMs}`
let warm: Warm | undefined
let known: { bin: string; at: number; state: AppleState; context?: number } | undefined // its last status, KNOWN_MS; an error ends it
const KNOWN_MS = 30_000
let turn: Promise<unknown> = Promise.resolve()

async function start(bin: string): Promise<Warm | undefined> {
  const c = spawn(bin, ['--serve'], { env: keptEnv(process.env, ['LAKI_APPLE_IDLE_MS']), stdio: ['pipe', 'pipe', 'ignore'] })
  own(c, "Apple's model")
  c.unref()
  for (const s of [c.stdin, c.stdout]) (s as unknown as { unref?: () => void }).unref?.() // it never keeps a stopping daemon
  let now: { ok: (r: Reply) => void; no: (e: Error) => void } | undefined
  let buf = ''
  const over = () => ((w.gone = true), now?.no(new Gone('it stopped')))
  const w: Warm = {
    bin,
    answered: 0,
    ask: (req, ms, signal) =>
      new Promise<Reply>((ok, no) => {
        if (signal?.aborted) return no(new Error('stopped'))
        if (w.gone) return no(new Gone('it stopped'))
        const end = (f: () => void) => (clearTimeout(t), signal?.removeEventListener('abort', stop), (now = undefined), f())
        const kill = (why: string) => end(() => ((w.gone = true), c.kill('SIGKILL'), no(new Error(why)))) // its answer would come to the next ask
        const stop = () => kill('stopped')
        const t = setTimeout(() => kill(`no answer in ${Math.round(ms / 1000)} s`), ms)
        signal?.addEventListener('abort', stop, { once: true })
        now = { ok: r => end(() => ok(r)), no: e => end(() => no(e)) }
        c.stdin!.write(`${JSON.stringify(req)}\n`)
      }),
  }
  c.on('error', over).on('exit', over)
  c.stdin!.on('error', () => {}) // gone before it read: its exit says so
  c.stdout!.setEncoding('utf8').on('data', (d: string) => {
    buf += d
    const n = buf.indexOf('\n')
    if (n < 0 && buf.length < 1 << 20) return
    const line = buf.slice(0, n < 0 ? undefined : n)
    buf = n < 0 ? '' : buf.slice(n + 1)
    let j: unknown
    try {
      j = JSON.parse(line)
    } catch {}
    if (j && typeof j === 'object' && !Array.isArray(j)) return void (w.answered++, now?.ok(j as Reply))
    ;(w.gone = true), c.kill('SIGKILL'), now?.no(new Error("its answer can't be read"))
  })
  // what it is, first: an older build reads to the end of its input and never answers this
  const hello = await w.ask({ op: 'status' }, HELLO_MS).catch((e: Error) => e)
  if (hello instanceof Error) return void ((w.gone = true), c.kill('SIGKILL'), single.set(buildOf(bin), Date.now()))
  learnt(bin, hello)
  return w
}
const fresh = (bin: string) => (known?.bin === bin && Date.now() - known.at < KNOWN_MS ? known : undefined)
const learnt = (bin: string, r: Reply) => (known = { bin, at: Date.now(), state: STATES.find(s => s === r.state) ?? 'unsupported', ...(typeof r.context === 'number' && { context: r.context }) })

async function served(bin: string, req: { op: string }, ms: number, signal?: AbortSignal): Promise<Reply> {
  const told = () => (req.op === 'status' ? fresh(bin) : undefined) // by the ask before it, or as it started
  for (let again = 0; again < 2 && !alone(bin); again++) {
    if (signal?.aborted) throw new Error('stopped')
    if (!warm || warm.gone || warm.bin !== bin) warm = await start(bin)
    if (!warm) break
    const w = warm
    const s = told()
    if (s) return s
    try {
      return await w.ask(req, ms, signal)
    } catch (e) {
      if (!(e instanceof Gone)) throw e
      if (w.answered < 2) single.set(buildOf(bin), Date.now()) // it answered its status alone, and ended
    }
  }
  return told() ?? run(bin, req, ms, signal)
}
// in its turn; a stopped one is told at once, whatever is before it
function ask(bin: string, req: { op: string } & Record<string, unknown>, ms: number, signal?: AbortSignal): Promise<Reply> {
  const mine = turn.then(() => served(bin, req, ms, signal))
  turn = mine.catch(() => {})
  if (!signal) return mine
  return new Promise((ok, no) => {
    const stop = () => no(new Error('stopped'))
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
    mine.then(ok, no).finally(() => signal.removeEventListener('abort', stop))
  })
}
async function status(bin: string, ms: number, signal?: AbortSignal) {
  const s = fresh(bin)
  if (s) return s
  const r = await ask(bin, { op: 'status' }, ms, signal)
  return fresh(bin) ?? learnt(bin, r)
}
export const appleState = (bin: string, ms = 10_000): Promise<AppleState> => status(bin, ms).then(s => s.state, () => 'unsupported')
export async function appleOnce(bin: string, o: { system: string; prompt: string; signal?: AbortSignal }, ms = 60_000): Promise<string> {
  try {
    const max = appleMax((await status(bin, Math.min(ms, 10_000), o.signal)).context)
    if (o.system.length + o.prompt.length > max) throw new Long(APPLE_WHY.long)
    const r = await ask(bin, { op: 'complete', system: o.system, prompt: o.prompt, maxChars: max }, ms, o.signal)
    if (typeof r.text === 'string' && r.text.trim()) return r.text
    throw new Error(APPLE_WHY[String(r.code)] ?? (typeof r.error === 'string' ? r.error.slice(0, 300) : 'no answer'))
  } catch (e) {
    if (!(e instanceof Long)) known = undefined // it may have been turned off, or be ready now: asked again next time
    throw e
  }
}
class Long extends Error {}
