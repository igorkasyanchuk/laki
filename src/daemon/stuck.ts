// #3: a worker that can't go on, told once to its lead: the agent tab that started its workspace (laki new from its tab,
// the workspace's fromTab: Created by). Why it stopped and the next step go into the lead's own chat (queued for its
// turn's end, as Laki's own sends are), on the worker's tab view (stuck: laki wait's line, the workers dock's row), and
// in the workspace's log. Once per stretch: the key (its kind and the turn it hit) is kept on the tab (state.json), so a
// restart doesn't say it again; a Stop you pressed, a clean end or a tab you closed never counts. R57: a bot that waits on it is told the same way
import { fenced, untrusted } from '../shared/fence.ts'
import { AGENT_NAMES, isAgent, type SetupFail, type Tab, type TabStuck, type Workspace } from '../shared/types.ts'
import { broadcast, log, rtOf, save, send, sessions, state, tracked, wsLog } from './core.ts'
import { meterView } from './meters.ts'
import { mutedWs, phoneOver } from './phone.ts'
import { followHooks } from './botFollow.ts'

// X49: limit: main.ts: phone.ts limitPhone. R76: step: botBatch.ts' (a batch's worker: is it one; kind: it failed so)
export const stuckHooks: { limit?: (t: Tab, reset?: number) => void; step?: (t: Tab, kind?: 'exited' | 'silent') => boolean } = {}
export const SILENT_MS = Number(process.env.LAKI_STUCK_SILENT_MS) || 10 * 60_000 // no output, or retrying an API error, this long
export const BG_MS = Number(process.env.LAKI_STUCK_BG_MS) || 20 * 60_000 // its turn ended with a background task still running

const AGENT_WORDS: Record<string, string> = { claude: 'Claude', codex: 'Codex', gemini: 'Antigravity', grok: 'Grok', opencode: 'OpenCode' }
const hm = (ms: number) => (d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${ms - Date.now() > 20 * 3600e3 ? ` ${d.toDateString().slice(4, 10)}` : ''}`)(new Date(ms)) // 14:20; a day off: its date too

// C50: what whoever waits on a signed-out agent hears: nothing of theirs helps
export const SIGN_IN = "only the user can sign in: wait, its message goes by itself after that; don't start another worker on its task"
// what it says, by kind: why (a line) and the next step (laki's words for the lead)
export function stuckWords(t: Tab, kind: TabStuck['kind'], o: { reset?: number; failed?: string; code?: number; retry?: string; bg?: string } = {}) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  const ref = ws?.name || t.workspace
  const other = t.preset === 'codex' ? 'claude' : 'codex'
  const again = `laki send ${ref} "continue"`
  const agent = AGENT_WORDS[t.preset ?? ''] ?? (isAgent(t.preset) ? AGENT_NAMES[t.preset] : t.preset) ?? 'its agent'
  switch (kind) {
    case 'limit':
      return { why: `${agent} plan limit${o.reset ? ` (resets ${hm(o.reset)})` : ''}`, next: `${again} after the reset, or start its task again on another agent: laki new <project> --preset ${other} --prompt "<its task>"` }
    case 'signedout':
      return { why: `${agent} is signed out`, next: SIGN_IN }
    case 'failed':
      return { why: `its turn failed (its error: "${(o.failed ?? 'an API error').replace(/\s+/g, ' ').slice(0, 200)}")`, next: `${again} to try again, or laki screen ${ref} to see it` }
    case 'exited':
      return { why: `its process ended mid-turn${o.code !== undefined ? ` (code ${o.code})` : ''}`, next: `laki screen ${ref} for its last screen; Enter in its tab (the user's) starts it again with its chat, or laki tab ${ref} --preset ${t.preset ?? 'claude'} starts a new one without it` }
    case 'retrying':
      return { why: `it has retried an API error for ${Math.round(SILENT_MS / 60_000)} minutes${o.retry ? ` (${o.retry})` : ''}`, next: `wait for it, or laki send ${ref} --interrupt "stop and say where you are" and start the task again on another agent` }
    case 'silent':
      return { why: `nothing from it for ${Math.round(SILENT_MS / 60_000)} minutes mid-turn`, next: `laki screen ${ref} to see where it is; laki send ${ref} "continue" if it stopped` }
    case 'background':
      return { why: `its turn ended ${Math.round(BG_MS / 60_000)} minutes ago with a background task still running${o.bg ? ` (${o.bg})` : ''}`, next: `wait for it (laki wait ${ref} again), or laki send ${ref} "check on your background task"` }
  }
}

// a worker's stuck stretch: on its view, then told to its lead once (key: the kind and the turn it hit)
export function stuck(t: Tab, kind: TabStuck['kind'], o: Parameters<typeof stuckWords>[2] = {}) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (kind === 'exited' || kind === 'silent') stuckHooks.step?.(t, kind) // R76: a batch's step: failed, its batch held
  // R57: a bot that waits on it (botFollow.ts) hears of it too; a limit, a sign-in and a failed turn its turn's end tells it (bots.ts)
  const bots = kind !== 'limit' && kind !== 'signedout' && kind !== 'failed' && !!followHooks.on?.(t)
  // X49: a plan limit is told whoever opened the workspace (a lead or you): its reset and Continue on the paired agent
  // (phone.ts limitPhone: the push and its button; the view's stuck: Needs you's), once a stretch
  if (kind === 'limit' && ws && tracked(t) && rtOf(t.id).limitTold !== (rtOf(t.id).stretchAt ?? 0)) {
    rtOf(t.id).limitTold = rtOf(t.id).stretchAt ?? 0 // 0: a stretch this daemon didn't see start (a restart)
    stuckHooks.limit?.(t, o.reset)
    if (!ws.fromTab) rtOf(t.id).stuck = { kind, ...stuckWords(t, kind, o), at: Date.now() }
  }
  if (!ws || (!ws.fromTab && !bots) || !tracked(t)) return // no lead: the user's own workspace, told as before
  const r = rtOf(t.id)
  const key = `${kind}:${r.stretchAt ?? 0}` // the stretch since its turn began (runAt goes as it idles)
  const { why, next } = stuckWords(t, kind, o)
  if (ws.fromTab) r.stuck = { kind, why, next, at: Date.now() }
  if (t.stuckTold === key) return
  t.stuckTold = key
  save()
  wsLog(ws, `${t.name} stuck: ${why}`)
  if (bots) followHooks.tell?.(t, `stopped: ${why}. Next: ${next}`, undefined, kind === 'exited' ? 'done' : 'working') // a process gone ends it; a silence or a retry may yet come to an end
  const lead = state.tabs.find(x => x.id === ws.fromTab)
  const s = lead && sessions.get(lead.id)
  if (!lead || !s || s.exited || !tracked(lead)) return // its lead gone: the view and laki wait say it
  try {
    send({ target: lead.id, text: `Laki: your worker ${ws.name || ws.id} (${t.name}) stopped: ${why}.\nNext: ${next}`, whenIdle: true }) // why: Laki's words; an error's own quoted and cut (stuckWords)
  } catch (e) {
    log(`stuck ${t.id}: ${(e as Error).message}`)
  }
}

// A128: a workspace's setup script failed (core's setupFailed: never one you closed, nor an archive's): told once each time
// to whoever started it, as a worker's other ends are: its bot, its lead's chat; the window and the phone, unless its bot
// or a mute keeps it from you (its own words, masked already, fenced for an agent)
export function setupTold(ws: Workspace, tab: Tab, f: SetupFail) {
  followHooks.setup?.(ws, f)
  const said = `its setup script ended with code ${f.code}`
  const last = f.lines.at(-1)
  const text = `${said[0].toUpperCase()}${said.slice(1)}${last ? `: ${last}` : ''}`
  broadcast({ ev: 'setupFailed', ws: ws.id, tab: tab.id, text })
  if (!mutedWs(ws)) phoneOver(tab, text, false, () => state.workspaces.find(w => w.id === ws.id)?.setupFail?.at === f.at)
  const lead = state.tabs.find(x => x.id === ws.fromTab)
  const s = lead && sessions.get(lead.id)
  if (!lead || !s || s.exited || !tracked(lead)) return
  try {
    send({ target: lead.id, text: `Laki: your worker ${ws.name || ws.id}'s setup script ended with code ${f.code}: its worktree may not be ready.${f.lines.length ? ` ${untrusted("The script's last lines")}\n${fenced(f.lines.join('\n'))}` : ''}\nNext: laki run ${ws.id} setup runs it again`, whenIdle: true })
  } catch (e) {
    log(`setup ${ws.id}: ${(e as Error).message}`)
  }
}

// a running worker's long silence or retry, and an ended turn's background task (core's sweepRunning, every few seconds)
export function stuckScan(t: Tab, now: number) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (!ws?.fromTab && !followHooks.on?.(t) && !stuckHooks.step?.(t)) return
  const r = rtOf(t.id)
  const s = sessions.get(t.id)
  if (!s || s.exited) return
  if (r.status === 'running') {
    const m = meterView(t)
    if (m.retry && m.retry.until > now) r.retryFrom ??= now // retrying since: its first retry seen this stretch
    else r.retryFrom = undefined
    if (r.retryFrom !== undefined && now - r.retryFrom > SILENT_MS) return stuck(t, 'retrying', { retry: m.retry?.why })
    if (now - s.lastOutput > SILENT_MS && !m.background?.now.length) return stuck(t, 'silent')
    if (r.stuck && (r.stuck.kind === 'silent' || r.stuck.kind === 'retrying') && now - s.lastOutput < SILENT_MS) r.stuck = undefined // it spoke again
    return
  }
  if (r.status !== 'idle' || !r.endAt) return
  const bg = meterView(t).background?.now ?? []
  if (r.stuck?.kind === 'background' && !bg.length) r.stuck = undefined // it ended
  else if (!r.stuck && bg.length && now - r.endAt > BG_MS) stuck(t, 'background', { bg: bg[0]?.name })
}
