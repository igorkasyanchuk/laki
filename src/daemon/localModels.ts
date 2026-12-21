// C6: the model servers running on this Mac (Settings › Agents & profiles › Local models): Ollama's /api/tags and LM
// Studio's /v1/models, asked on 127.0.0.1 only, 500 ms each; none answering is an empty list, never an error. Each
// model's size against this Mac's memory: fits (60% of it at most) or tight. Make a profile (the renderer's) gives a
// Codex profile its --oss provider at that address. ponytail: the default ports only (11434, 1234)
import { totalmem } from 'node:os'
import type { LocalModel } from '../shared/types.ts'

const MS = 500
const json = (port: number, path: string) =>
  fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(MS) }).then(r => (r.ok ? r.json() : undefined), () => undefined).catch(() => undefined) as Promise<Record<string, unknown> | undefined>
const fitOf = (size: unknown, mem: number) => (typeof size === 'number' && size > 0 ? { size, fit: size <= mem * 0.6 ? ('fits' as const) : ('tight' as const) } : {})
export async function localModels(o: { ollama?: number; lmstudio?: number; mem?: number } = {}): Promise<LocalModel[]> {
  const mem = o.mem ?? totalmem()
  const [ol, lm] = [o.ollama ?? 11434, o.lmstudio ?? 1234]
  const [tags, list] = await Promise.all([json(ol, '/api/tags'), json(lm, '/v1/models')])
  const models = Array.isArray(tags?.models) ? (tags.models as Record<string, unknown>[]) : []
  const data = Array.isArray(list?.data) ? (list.data as Record<string, unknown>[]) : []
  const id = (x: unknown) => (typeof x === 'string' && x.length <= 200 ? x : '')
  return [
    ...models.flatMap(m => (n => (n ? [{ server: 'ollama' as const, id: n, endpoint: `http://127.0.0.1:${ol}/v1`, ...fitOf(m.size, mem) }] : []))(id(m.name ?? m.model))),
    ...data.flatMap(m => (n => (n ? [{ server: 'lmstudio' as const, id: n, endpoint: `http://127.0.0.1:${lm}/v1`, ...fitOf(m.size, mem) }] : []))(id(m.id))),
  ].slice(0, 100)
}
// C17: Ollama's pull (its progress, a line at a time, to onLine) and unload (keep_alive 0), on 127.0.0.1 only; LM
// Studio's are its own app's. A model's name as Ollama spells one (llama3.1:8b, hf.co/x/y:Q4_K_M)
export const OLLAMA_PORT = () => Number(process.env.LAKI_OLLAMA_PORT) || 11434
export const MODEL_NAME = /^[\w.:/-]{1,200}$/
const ollama = (path: string, body: object, ms: number) => fetch(`http://127.0.0.1:${OLLAMA_PORT()}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) })
const pulls = new Set<string>()
export async function localPull(model: string, onLine: (p: { status: string; pct?: number }) => void) {
  if (!MODEL_NAME.test(model)) throw new Error("a model's name, as Ollama spells it (llama3.1:8b)")
  if (pulls.has(model)) throw new Error(`${model} is being pulled already`)
  pulls.add(model)
  try {
    // ponytail: 6 hours at most for one pull; a slower one is started again (Ollama picks up where it stopped)
    const res = await ollama('/api/pull', { model, stream: true }, 6 * 3600e3).catch(() => undefined)
    if (!res?.ok || !res.body) throw new Error(res ? `Ollama said ${res.status}` : 'no Ollama on this Mac (127.0.0.1)')
    let rest = ''
    for await (const chunk of res.body) {
      const lines = (rest + Buffer.from(chunk).toString('utf8')).split('\n')
      rest = lines.pop() ?? ''
      for (const l of lines.filter(x => x.trim())) {
        const x = (() => { try { return JSON.parse(l) as { status?: string; error?: string; completed?: number; total?: number } } catch { return {} } })()
        if (x.error) throw new Error(`Ollama: ${String(x.error).slice(0, 200)}`)
        if (x.status) onLine({ status: String(x.status).slice(0, 100), ...(x.total && x.completed !== undefined && { pct: Math.min(100, Math.round((x.completed / x.total) * 100)) }) })
      }
    }
  } finally {
    pulls.delete(model)
  }
}
export async function localUnload(model: string) {
  if (!MODEL_NAME.test(model)) throw new Error("a model's name")
  const res = await ollama('/api/generate', { model, keep_alive: 0 }, 10_000).catch(() => undefined)
  if (!res?.ok) throw new Error(res ? `Ollama said ${res.status}` : 'no Ollama on this Mac (127.0.0.1)')
}
