// `laki hook <state> [json]` (`ping`: exits 0, doctor's check): what agents' hooks run (core.ts hookArgv), on its own so a hook loads conn.ts only, not
// the whole CLI (a node start per tool call). It runs as it's loaded: as the entry, or imported by main.ts' `hook`,
// the same argv either way. It never fails or blocks the agent for more than a second, but for claude's PreToolUse
// while an extension's tool gate is on (the daemon's tool-gates file, widgetEvents.ts toolGate): up to TOOL_WAIT,
// then what the daemon answered (a deny, a changed input) printed as claude's JSON; no answer: the call goes, unless
// the tool-gates file says {"failClosed":true} (S11: an extension asked for it): then a deny saying try again. And
// claude's Elicitation (#1, state elicit: an MCP server's form or link): while its card waits, ELICIT_WAIT at most (the
// agent waits for you either way); no answer, or the daemon gone: nothing printed, claude asks in its own dialog
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, rpc } from '../shared/conn.ts'

const TOOL_WAIT = 3500 // the daemon's TOOL_GATE_MS and its own time
const ELICIT_WAIT = (Number(process.env.LAKI_ELICIT_WAIT) || 10 * 60_000) + 2000 // the daemon's (core.ts) and its own time
const [, , , state, extra] = process.argv
if (state === 'ping') process.exit(0) // doctor's: the command runs, nothing sent
const tab = process.env.LAKI_TAB
if (!tab) process.exit(0)
let payload: unknown = {}
// this tab's start's (core.ts spawnTab): the daemon takes a tab's state with it only. Its file's (LAKI_HOOK_FILE: an env is
// any process's of yours to read, a file in Laki's data folder no sandbox's), else the env's (a tab an older Laki started)
const key = process.env.LAKI_HOOK || (f => {
  try {
    return f ? readFileSync(f, 'utf8').trim() : undefined
  } catch {} // gone: as none (laki hook never fails)
})(process.env.LAKI_HOOK_FILE)
// R2: a turn's end or an ask the daemon didn't answer (restarting, stalled) kept for it to replay (daemon/hookSpool.ts),
// so its Done check and notices still come; with the key only (the replay checks it), once; never fails or waits. R187:
// the second's quit writes it too, on a Mac too busy for the call to give up in time (a payload not read yet: without it)
let spool = () => {
  spool = () => {}
  if (!key || !(/^(idle|done|waiting|failed)$/.test(state) || (state === 'cursor' && (payload as { hook_event_name?: unknown })?.hook_event_name === 'stop'))) return // cursor-agent's turn end
  const row = `${JSON.stringify({ tab, state, payload, key, at: Math.round(performance.timeOrigin) })}\n`
  const d = join(dataDir(), 'hooks-late')
  const bare = tab.replace(/[^\w.-]/g, '')
  try {
    mkdirSync(join(d, bare), { recursive: true, mode: 0o700 }) // R22: a folder of the tab's (a Linux sandbox binds it whole)
    appendFileSync(join(d, bare, 'events.jsonl'), row, { mode: 0o600 })
  } catch {
    // a wrapped tab started before R22: its sandbox lets it write the flat <tab>.jsonl only (hookSpool reads both)
    try {
      appendFileSync(join(d, `${bare}.jsonl`), row, { mode: 0o600 })
    } catch {} // a sandbox that can't write there: lost, as before
  }
}
let quit = setTimeout(() => (spool(), process.exit(0)), 1000) // never hold the agent up
try {
  if (extra) payload = JSON.parse(extra)
  else if (!process.stdin.isTTY) {
    const text = await new Promise<string>(r => {
      let s = ''
      process.stdin.setEncoding('utf8') // a character split between two reads kept whole
      process.stdin.on('data', d => (s += d)).on('end', () => r(s)).on('error', () => r(s))
      setTimeout(() => r(s), 400)
    })
    if (text.trim()) payload = JSON.parse(text)
  }
} catch {}
// Cursor's payload: the user's email and folders go nowhere (not to the daemon, nor into a late hook's file); of what a
// command printed, its start
if (state === 'cursor' && payload && typeof payload === 'object') {
  const p = payload as Record<string, unknown>
  for (const k of ['user_email', 'workspace_roots', 'tool_output']) delete p[k]
  if (typeof p.output === 'string') p.output = p.output.slice(0, 2000)
}
const gated = state === 'running' && (payload as { hook_event_name?: unknown })?.hook_event_name === 'PreToolUse' && existsSync(join(dataDir(), 'tool-gates'))
const closed = gated && (() => {
  try {
    return JSON.parse(readFileSync(join(dataDir(), 'tool-gates'), 'utf8')).failClosed === true
  } catch {
    return false // an empty one (an older daemon's), unreadable: as before
  }
})()
const elicit = state === 'elicit'
const wait = gated ? TOOL_WAIT : elicit ? ELICIT_WAIT : 700
if (gated || elicit) clearTimeout(quit), (quit = setTimeout(() => process.exit(0), wait + (closed ? 600 : 100))) // S11: a fail-closed deny written before it goes
// at: when this hook started (the process's start), so the daemon can tell one run in the background that comes late
const NONE = Symbol('no answer')
const got = await rpc('hook', { tab, state, payload, at: Math.round(performance.timeOrigin), ...(key && { key }) }, wait).catch((e: { answered?: true }) => (e?.answered ? undefined : NONE)) // its own no: nothing kept
if (got !== NONE) spool = () => {}
spool()
// S11: a fail-closed gate and no answer (the daemon restarting or stalled): claude's deny, so the call waits for Laki
const said = got === NONE ? (closed ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: "Laki's tool gate didn't answer: try again once Laki is back" } } : undefined) : got
// a pipe's write past its buffer ends later (macOS): exit once it's out, a second at most
if ((gated || elicit) && said && typeof said === 'object' && 'hookSpecificOutput' in said) clearTimeout(quit), (quit = setTimeout(() => process.exit(0), 1000)), process.stdout.write(JSON.stringify(said), () => process.exit(0))
else process.exit(0)
