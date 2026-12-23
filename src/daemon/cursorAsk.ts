// F52: a consult on Cursor's CLI: `cursor-agent -p` in its ask mode (it reads and answers, edits nothing), in the
// consult's sandbox (wrapBox.ts consultBox), its answer from its one JSON document. Its sign-in is in the Keychain, which
// that sandbox hides: a key in the profile's env (CURSOR_API_KEY) is what signs it in there; the error says so. Logged as
// any one-off call. ponytail: its question is in its argv (ps shows it to you): print mode reads none from stdin
import type { AiCall, Preset, Workspace } from '../shared/types.ts'
import { cursorNo, cursorSaid } from '../shared/cursorHook.ts'
import { agentOffSaid, agentOn } from '../shared/types.ts'
import { logCall } from './ai.ts'
import { state } from './core.ts'
import { execGroup, own } from './resources.ts'
import { consultBox } from './wrapBox.ts'

export async function cursorAsk(o: { prompt: string; system: string; ask: string; cwd: string; box: Workspace; preset: Preset; model?: string; signal?: AbortSignal; stop?: string; onCall?: (c: AiCall) => void }): Promise<string> {
  if (!agentOn(state.settings, 'cursor')) throw new Error(agentOffSaid('cursor'))
  const call: AiCall = { at: Date.now(), backend: 'cursor', model: o.model || 'cursor', in: 0, out: 0, ms: 0, tools: 0, ok: false, ask: o.ask.slice(0, 120) }
  const box = consultBox(o.box, 'cursor')
  const args = ['-p', '--output-format', 'json', '--mode', 'ask', '--trust', ...(o.model ? ['--model', o.model] : []), '--', `${o.system}\n\n${o.prompt}`]
  try {
    const out = await new Promise<string>((ok, no) => {
      const r = box ? box('cursor-agent', args) : { cmd: 'cursor-agent', args, done: () => {} }
      const c = execGroup(r.cmd, r.args, { cwd: o.cwd, env: { ...process.env, ...state.settings?.env, ...o.preset.env }, maxBuffer: 16 << 20, timeout: 600_000, signal: o.signal }, (e, so, se) => (e ? no(new Error(cursorNo((se || so).trim() || e.message, !!box))) : ok(so)))
      c.once('close', r.done).once('error', r.done)
      own(c, 'consult · cursor-agent', o.stop)
    })
    const said = cursorSaid(out)
    if (!said.text) throw new Error('cursor-agent: no answer')
    Object.assign(call, { in: said.in, out: said.out, ok: true })
    return said.text
  } catch (e) {
    call.error = (e as Error).message
    throw e
  } finally {
    call.ms = Date.now() - call.at
    o.onCall?.(call)
    try {
      logCall(call)
    } catch {} // the log's own trouble never fails the answer
  }
}
