// C31: one tool step's output out of a chat's file (the Reader's step, opened): claude's tool_result, codex's
// function_call_output, pi's toolResult, by its call's id. Pure; meters.ts' chatStep finds the file. Secrets out as a
// shared chat's (share.ts redact); the middle left out past LINES or BYTES: a command's end says why it failed
import { redact } from './share.ts'

const LINES = 200
const BYTES = 20 << 10
export type StepOut = { text: string; cut?: number /* lines left out of the middle */; failed?: true; gone?: true }

// a transcript's line, as far as it's read here; each field checked where it's used
type Line = { type?: unknown; message?: { role?: unknown; toolCallId?: unknown; isError?: unknown; content?: unknown }; payload?: { type?: unknown; call_id?: unknown; output?: unknown } }
const textOf = (c: unknown): string =>
  typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => (typeof x?.text === 'string' ? x.text : x?.type === 'image' || x?.type === 'input_image' ? '[an image]' : '')).filter(Boolean).join('\n') : c === undefined || c === null ? '' : JSON.stringify(c, null, 2)
// codex's shell answers { output, metadata }, as a string
const codexOut = (o: unknown): string => {
  try {
    const j = typeof o === 'string' ? JSON.parse(o) : o
    if (typeof j?.output === 'string') return j.output
  } catch {}
  return textOf(o)
}
export function stepOut(agent: string, jsonl: string, id: string): StepOut | undefined {
  for (const line of jsonl.split('\n')) {
    if (!line.includes(id)) continue
    let j: Line | null
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    if (agent === 'claude') {
      const r = j?.type === 'user' && Array.isArray(j.message?.content) && j.message.content.find((x: { type?: unknown; tool_use_id?: unknown } | null) => x?.type === 'tool_result' && x.tool_use_id === id)
      if (r) return trimmed(textOf(r.content), !!r.is_error)
    } else if (agent === 'pi') {
      const m = j?.type === 'message' ? j.message : undefined
      if (m?.role === 'toolResult' && m.toolCallId === id) return trimmed(textOf(m.content), !!m.isError)
    } else {
      const p = j?.type === 'response_item' ? j.payload : undefined
      if (typeof p?.type === 'string' && p.type.endsWith('_call_output') && p.call_id === id) return trimmed(codexOut(p.output), false)
    }
  }
}
export function trimmed(all: string, failed: boolean): StepOut {
  const lines = redact(all.replace(/\r\n?/g, '\n').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').trimEnd()).split('\n')
  const some = { ...(failed && { failed: true as const }) }
  const half = (from: string[], n: number) => {
    const out: string[] = []
    let room = BYTES / 2
    for (const l of from) {
      if (out.length >= n) break
      const s = l.length > 2000 ? `${l.slice(0, 2000)}…` : l
      if ((room -= Buffer.byteLength(s) + 1) < 0) break
      out.push(s)
    }
    return out
  }
  const top = half(lines, LINES / 2)
  const end = half(lines.slice(top.length).reverse(), LINES / 2).reverse()
  const cut = lines.length - top.length - end.length
  return { text: [...top, ...(cut ? [`… ${cut} ${cut === 1 ? 'line' : 'lines'} left out …`] : []), ...end].join('\n'), ...(cut && { cut }), ...some }
}
