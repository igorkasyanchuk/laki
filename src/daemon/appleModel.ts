// F18: Apple's on-device model for Laki AI's quick asks (aiOnce's fast: Explain, Read out, Improve prompt, Prompt blame, a
// bot's Dispatch), when you turn it on (Settings › AI): free, offline. native/laki-model.swift beside the app's binary
// (after-pack.cjs), one JSON request and answer an ask; no tools. Off a Mac, or a build without it: no such choice
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { keptEnv } from '../shared/env.ts'
import { appOf } from '../shared/helper.ts'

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
const APPLE_MAX = 8000 // characters in all: its context is 4,096 tokens, the answer's too; a denser text says long itself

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
export async function appleState(bin: string, ms = 10_000): Promise<AppleState> {
  const r = await run(bin, { op: 'status' }, ms).catch(() => ({}) as Record<string, unknown>)
  return STATES.find(s => s === r.state) ?? 'unsupported'
}
export async function appleOnce(bin: string, o: { system: string; prompt: string; signal?: AbortSignal }, ms = 60_000): Promise<string> {
  if (o.system.length + o.prompt.length > APPLE_MAX) throw new Error(APPLE_WHY.long)
  const r = await run(bin, { op: 'complete', system: o.system, prompt: o.prompt, maxChars: APPLE_MAX }, ms, o.signal)
  if (typeof r.text === 'string' && r.text.trim()) return r.text
  throw new Error(APPLE_WHY[String(r.code)] ?? (typeof r.error === 'string' ? r.error.slice(0, 300) : 'no answer'))
}
