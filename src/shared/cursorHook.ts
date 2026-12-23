// Cursor's CLI (cursor-agent) as a Laki agent: its hooks (Laki's plugin, `--plugin-dir <data>/cursor-plugin`: daemon/core.ts
// hookFiles) run `laki hook cursor` with Cursor's own payload, read here as the state Laki keeps (core.ts hook):
// sessionStart, its chat's id (session_id, what --resume takes); beforeSubmitPrompt, a turn at work (claude's
// UserPromptSubmit, its prompt); stop, the turn's end as its transcript's last line says it (Cursor sends two stops on an
// Esc, aborted then error: the transcript's turn_ended aborted makes both interrupted), its last answer from the same
// file. Only what Laki keeps goes on: never its user_email or folders. Pure: test/cursor.test.ts
import type { AgentModel } from './types.ts'

const ID = /^[A-Za-z0-9][\w-]{7,79}$/ // never a flag to --resume
type Row = { role?: string; type?: string; status?: string; error?: string; message?: { content?: { type?: string; text?: string }[] } }
const rows = (tail: string) =>
  tail
    .split('\n')
    .map(l => {
      try {
        return JSON.parse(l) as Row
      } catch {
        return undefined // the first line of a tail read from the middle
      }
    })
    .filter((r): r is Row => !!r && typeof r === 'object')
// the turn's last answer: the last assistant row with words, after the last user row
export function cursorAnswer(tail: string): string | undefined {
  const rs = rows(tail)
  const from = rs.findLastIndex(r => r.role === 'user')
  const a = rs.slice(from + 1).findLast(r => r.role === 'assistant' && r.message?.content?.some(c => c.type === 'text' && c.text?.trim()))
  return a?.message?.content?.filter(c => c.type === 'text' && c.text).map(c => c.text).join('\n').trim() || undefined
}
// shell: what the command that just ended printed (its afterShellExecution, right before)
export function cursorHook(p: Record<string, unknown>, tail = '', shell = ''): { state: string; payload: Record<string, unknown> } {
  const id = [p.session_id, p.conversation_id].find((x): x is string => typeof x === 'string' && ID.test(x))
  const base = { ...(id && { session_id: id }) }
  switch (p.hook_event_name) {
    case 'sessionStart':
      return { state: 'start', payload: base }
    case 'beforeSubmitPrompt':
      return { state: 'running', payload: { ...base, hook_event_name: 'UserPromptSubmit', ...(typeof p.prompt === 'string' && { prompt: p.prompt }), ...(Array.isArray(p.attachments) && { attachments: p.attachments.slice(0, 20) }) } } // C12: its files, paths only
    // F52: a shell command's end as claude's Bash says it (core.ts loopCount): its failure by what it printed, since
    // Cursor's own error_message is "Command failed" for all; one you refused or stopped isn't a failure
    case 'postToolUse':
    case 'postToolUseFailure': {
      const command = (p.tool_input as { command?: unknown } | undefined)?.command
      if (p.tool_name !== 'Shell' || typeof command !== 'string') break
      const ok = p.hook_event_name === 'postToolUse'
      return { state: 'running', payload: { ...base, hook_event_name: ok ? 'PostToolUse' : 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command }, ...(!ok && { error: shell || String(p.error_message ?? ''), ...((p.is_interrupt === true || p.failure_type === 'permission_denied') && { is_interrupt: true }) }) } }
    }
    case 'stop': {
      // this turn's end only: one after its prompt's row (Cursor may call the hook before it writes it: then its status)
      const rs = rows(tail)
      const ended = rs.slice(rs.findLastIndex(r => r.role === 'user') + 1).findLast(r => r.type === 'turn_ended')
      const status = ended?.status ?? p.status
      if (status === 'aborted') return { state: 'interrupted', payload: base }
      if (status === 'error') return { state: 'failed', payload: { ...base, error: (typeof ended?.error === 'string' && ended.error) || 'Cursor ended the turn with an error' } }
      const said = cursorAnswer(tail)
      return { state: 'idle', payload: { ...base, ...(said && { last_assistant_message: said }) } }
    }
  }
  return { state: 'running', payload: base } // another event (one Laki's plugin doesn't ask for): it works
}

// cursor-agent models: "id - Its Name", the one it uses "(current)" or "(default)" after its name
export function cursorModels(out: string): AgentModel[] {
  const seen = new Map<string, AgentModel>()
  for (const l of out.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').split('\n')) {
    const m = /^\s*([a-z0-9][\w.:@/+-]*)\s+-\s+(\S.*?)\s*$/.exec(l) // its ids are lowercase: a "Note - …" line isn't one
    if (!m || seen.has(m[1])) continue
    const def = /\((?:[^)]*\b)?(current|default)\b[^)]*\)/i.test(m[2])
    const name = m[2].replace(/\s*\([^)]*\)\s*$/, '').replace(/[​-‍]/g, '').trim()
    seen.set(m[1], { id: m[1], name: name || m[1], ...(def && { def: true }) })
  }
  return [...seen.values()]
}

// a cursor-agent Laki can start: its --help names --trust and --plugin-dir (an older one stops on "unknown option")
export const cursorReady = (help: string) => /(^|\s)--trust\b/m.test(help) && /(^|\s)--plugin-dir\b/m.test(help)

// F52: how full its context is, by its footer, the line under its prompt box ("Auto · 12%"): it says it nowhere else (its
// chat file has no tokens). None there (a menu, a turn at work, a line of an answer): undefined
export function cursorPct(screen: string): number | undefined {
  const ls = screen.split('\n')
  const box = ls.findLastIndex(l => /^\s*→ /.test(l))
  const m = box < 0 ? undefined : ls.slice(box + 1).map(l => /^\s*\S.*? · (\d{1,3}(?:\.\d+)?)%(?=\s|$)/.exec(l)).find(Boolean)
  return m && Number(m[1]) <= 100 ? Number(m[1]) : undefined
}

// F52: its print mode (a consult's, daemon/cursorAsk.ts)
type Said = { type?: string; is_error?: boolean; result?: string; usage?: { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number } }
/** Its answer and tokens from what `--output-format json` printed; its last line, so a warning before it is no matter. */
export function cursorSaid(out: string): { text: string; in: number; out: number } {
  for (const l of out.trim().split('\n').reverse()) {
    let j: Said
    try {
      j = JSON.parse(l) as Said
    } catch {
      continue
    }
    if (j?.type !== 'result') continue
    if (j.is_error) throw new Error(`cursor-agent: ${j.result || 'it ended with an error'}`)
    return { text: String(j.result ?? '').trim(), in: (j.usage?.inputTokens ?? 0) + (j.usage?.cacheReadTokens ?? 0), out: j.usage?.outputTokens ?? 0 }
  }
  return { text: '', in: 0, out: 0 }
}
// what it said as it failed, its sign-in with what to do
export const cursorNo = (said: string, boxed: boolean) =>
  /authentication required|not logged in|agent login|keychain/i.test(said)
    ? `cursor-agent isn't signed in${boxed ? " in a consult's sandbox, which hides the Keychain: put CURSOR_API_KEY in its profile's env (Settings › Agents & profiles), or use laki ask" : ': run cursor-agent login in a terminal'}`
    : `cursor-agent: ${said.replace(/\s+/g, ' ').slice(0, 300)}`
