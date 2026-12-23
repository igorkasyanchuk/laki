// What Laki writes for agents to run (core.ts writeHooks, hookFiles), out of core.ts (E3): claude's status line
// script, opencode's plugin, Pi's extension and cursor-agent's plugin. HOOK in the last two: the `laki hook` argv, filled in by hookFiles.

// claude's status line command (meters.ts): runs at every redraw, so sh only, never fails. Its JSON kept for the tab
// (a rename: never half a file), then your own command with the same input (unset first: one that runs this again ends)
export const STATUS_SH = `#!/bin/sh
# Laki: keeps claude's status line JSON for its tab, then runs your own status line with the same input
in=$(cat)
if [ -n "$LAKI_TAB" ] && [ -n "$LAKI_STATUSLINE_DIR" ]; then
  t="$LAKI_STATUSLINE_DIR/$LAKI_TAB.$$.tmp"
  printf '%s' "$in" 2>/dev/null > "$t" && mv -f "$t" "$LAKI_STATUSLINE_DIR/$LAKI_TAB.json" 2>/dev/null
fi
c=$LAKI_STATUSLINE_CMD
unset LAKI_STATUSLINE_CMD
[ -n "$c" ] && printf '%s' "$in" | /bin/sh -c "$c"
exit 0
`

// opencode's events as claude's hooks: a session (not a subagent's) made, busy, asking, idle
export const OPENCODE_PLUGIN = `// Laki's plugin (Laki writes it): tells Laki when this tab's turns start and end
import { execFile } from 'node:child_process'
const hook = HOOK
export const LakiPlugin = async ({ client }) => {
  if (!process.env.LAKI_TAB || globalThis.__laki) return {}
  globalThis.__laki = true
  let last = Promise.resolve() // one report at a time, in order: running then waiting must not arrive swapped
  const report = (state, payload = {}) =>
    (last = last.then(async () => {
      const p = typeof payload === 'function' ? await payload().catch(() => ({})) : payload
      await new Promise(done => execFile(hook[0], [...hook.slice(1), 'hook', state, JSON.stringify(p)], () => done()))
    }))
  // the session's last answer, for the notification
  const answer = async id => {
    const { data = [] } = await client.session.messages({ path: { id } })
    const m = data.findLast(m => m.info?.role === 'assistant')
    return { last_assistant_message: (m?.parts ?? []).filter(x => x.type === 'text').map(x => x.text).join('\\n') }
  }
  const subagents = new Set()
  let now = 'idle'
  // a state once: failed or interrupted end the turn, so the idle that follows them says nothing
  const to = (state, payload) => {
    const k = state === 'running' || state === 'waiting' ? state : 'idle'
    return k !== now && ((now = k), report(state, payload))
  }
  return {
    event: async ({ event }) => {
      const p = event.properties ?? {}
      const id = p.sessionID ?? p.info?.id
      if (event.type === 'session.created') return p.info?.parentID ? subagents.add(id) : report('start', { session_id: id })
      if (!id || subagents.has(id)) return
      const t = event.type === 'session.status' ? 'session.' + p.status?.type : event.type
      if (t === 'session.busy') to('running')
      else if (t === 'session.idle') to('idle', () => answer(id))
      else if (t === 'session.error' && p.error?.name === 'MessageAbortedError') to('interrupted') // Esc
      else if (t === 'session.error') to('failed', { error: p.error?.data?.message ?? p.error?.message })
      else if (t === 'permission.asked' || t === 'question.asked') to('waiting')
    },
    'tool.execute.after': async input => now === 'waiting' && !subagents.has(input?.sessionID) && to('running'), // answered
  }
}
`

// Pi's turns as claude's hooks (Laki's extension, loaded with -e: Pi has no hooks of its own): its session as it starts
// (a new one, a resumed or forked one too), a prompt's run, its end with the last answer and the context it fills (Esc:
// interrupted; an API error: failed). Never awaited by Pi: laki hook runs beside it, one at a time, 10 s at most each
export const PI_EXTENSION = `// Laki's extension (Laki writes it): tells Laki when this tab's turns start and end
import { execFile } from 'node:child_process'
const hook = HOOK
export default function (pi) {
  if (!process.env.LAKI_TAB) return
  let last = Promise.resolve() // one report at a time, in order: running then idle must not arrive swapped
  const report = (state, payload = {}) =>
    void (last = last.then(() => new Promise(done => execFile(hook[0], [...hook.slice(1), 'hook', state, JSON.stringify(payload)], { timeout: 10000 }, () => done()))))
  const fill = ctx => {
    try {
      const u = ctx.getContextUsage?.()
      return u ? { context_window: u.contextWindow, context_tokens: u.tokens ?? undefined } : {}
    } catch {
      return {}
    }
  }
  pi.on('session_start', (_e, ctx) => void report('start', { session_id: ctx.sessionManager.getSessionId() }))
  pi.on('agent_start', () => void report('running'))
  pi.on('agent_end', (e, ctx) => {
    const a = [...(e?.messages ?? [])].reverse().find(m => m?.role === 'assistant')
    const text = (Array.isArray(a?.content) ? a.content : []).filter(x => x?.type === 'text').map(x => x.text).join('\\n')
    if (a?.stopReason === 'aborted') return void report('interrupted', fill(ctx))
    if (a?.stopReason === 'error') return void report('failed', { error: a.errorMessage, ...fill(ctx) })
    report('idle', { last_assistant_message: text, ...fill(ctx) })
  })
}
`

// cursor-agent's plugin (--plugin-dir <data>/cursor-plugin, agentCmd: ~/.cursor never written): its manifest, and its
// hooks: a chat's start (its id), a prompt taken, a turn's end, each `laki hook cursor` with Cursor's JSON on stdin
// (shared/cursorHook.ts reads it); they print nothing, so Cursor goes on as it would. F52: a shell command's end too, for the
// loop check: its output (afterShellExecution, which says no exit code), then whether it worked (postToolUse, …Failure)
export const CURSOR_PLUGIN = JSON.stringify({ name: 'laki', version: '1.0.0', description: "Laki's hooks: tells Laki when this tab's turns start and end" }, null, 2)
const CURSOR_EVENTS: [event: string, matcher?: string][] = [['sessionStart'], ['beforeSubmitPrompt'], ['stop'], ['afterShellExecution'], ['postToolUse', 'Shell'], ['postToolUseFailure', 'Shell']]
export const cursorHooks = (cmd: string) => JSON.stringify({ version: 1, hooks: Object.fromEntries(CURSOR_EVENTS.map(([e, matcher]) => [e, [{ command: cmd, timeout: 5, ...(matcher && { matcher }) }]])) }, null, 2)
