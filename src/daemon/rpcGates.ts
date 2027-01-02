// The RPC gates on a caller's call, out of main.ts (E3): what an agent's tab (agentNo, boxNo for a sandboxed one), remote
// access (remoteNo, ANSWER_SAYS) and Recording mode (hiddenNo) refuse, by method and what it says. main.ts' call() runs
// them; the load-time checks that every method is classed (they need api) stay there.
import * as core from './core.ts'
import * as phoneMod from './phone.ts'
import { denyOf, notable } from '../shared/ask.ts'
import { alertMacOnly } from './alerts.ts'
import { capRaises } from './cap.ts'
import { fromTab, type Params } from './agentAsks.ts'
import { AGENT_NO, AGENT_PROJECT_OK, AGENT_SETTINGS_OK, AGENT_WS_OK, FROM, REMOTE_KEYS, REMOTE_NO } from './gates.ts'
import { handOp, HIDDEN, isAgent, MASK, type Tab, type Workspace } from '../shared/types.ts'
import { wrapBin } from './wrapBox.ts'
import { typedOff } from './botTyped.ts'
import { wakeOff } from './wakeOn.ts'

// a settingsSet that changes one of these (sent back unchanged is fine: Settings saves them all)
const changes = (p: Params, keys: (k: string) => boolean) => Object.keys(p ?? {}).some(k => keys(k) && JSON.stringify(p[k]) !== JSON.stringify((core.state.settings as Record<string, unknown> | undefined)?.[k]))
// an agent's: every setting but the look and layout (gates.ts AGENT_SETTINGS_OK); what call() and whoCalls add is no setting
const CALL_KEYS = new Set(['from', 'caller', 'byClient', 'now', 'touchTicket', 'cid'])
const agentSettingsNo = (p: Record<string, unknown>) => changes(p, k => !AGENT_SETTINGS_OK.has(k) && !CALL_KEYS.has(k))
// S11: and what puts something on the internet, or runs later or in every new workspace, as you: a tunnel, a share that
// never ends, a project's scripts, a scheduled task. A shell tab stays (the phone's own terminal: it's the user, signed in)
const SCRIPT_KEYS = ['setup', 'teardown', 'suspend', 'resume', 'run', 'test', 'lint', 'format', 'deploy', 'ticket', 'check', 'actions', 'env', 'mcp'] // mcp: a server is a command agents run
// a projectSet's config replaces the whole: a key left out clears it, an env value sent back masked (S3) is the one kept
type Server = { name?: string; env?: Record<string, unknown>; headers?: Record<string, unknown> }
const back = (env: object, was: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(env).map(([n, y]) => [n, y === MASK || y === `Bearer ${MASK}` ? was?.[n] : y]))
const mcpBack = (s: Server, was?: Server) => ({ ...s, ...(s?.env && typeof s.env === 'object' && { env: back(s.env, was?.env) }), ...(s?.headers && typeof s.headers === 'object' && { headers: back(s.headers, was?.headers) }) })
const norm = (k: string, v: unknown, cur: { env?: Record<string, unknown>; mcp?: unknown } | undefined): unknown => {
  const x = typeof v === 'string' ? v.trim() || undefined : k === 'env' && v && typeof v === 'object' ? back(v, cur?.env) : k === 'mcp' && Array.isArray(v) ? v.map(s => mcpBack(s, (cur?.mcp as Server[] | undefined)?.find(c => c?.name === s?.name))) : (v ?? undefined)
  return x && typeof x === 'object' && !Object.keys(x).length ? undefined : x // none and empty alike
}
const scriptsChange = (p: Params) => (c => !!c && typeof c === 'object' && (cur => SCRIPT_KEYS.some(k => JSON.stringify(norm(k, (Object.entries(c).find(([x]) => x === k) ?? [])[1], cur)) !== JSON.stringify(norm(k, cur?.[k], cur))))((core.state.projects.find(x => x.id === p.id) as any)?.config))(p?.config)
export const remoteNo = (method: string, p: Params) =>
  REMOTE_NO.has(method) ||
  (method === 'widgetSet' && (p?.on === true || (p?.net !== undefined && p.net !== false) || p?.source !== undefined)) ||
  (method === 'settingsSet' && changes(p, k => REMOTE_KEYS.test(k))) ||
  (method === 'shareStart' && Number(p?.hours ?? 0) === 0) || (method === 'ship' && p?.allowHooks !== undefined) || // S8: the branch's hooks, the Mac's own yes
  (method === 'projectSet' && (scriptsChange(p) || p?.allow !== undefined || p?.alwaysAsk !== undefined || p?.mcpRules !== undefined || p?.teamMessages !== undefined || p?.chatHistory !== undefined || p?.envAllow !== undefined)) || // C16: its MCP rules too; A64: whether a family's messages ask // F14: a project's auto-answer rules, F15: its Always ask for: the Mac's own
  (method === 'botBatchRetry' && !!p?.allow) || // M34: files past its plan: seen and taken on the Mac
  (method === 'alertAnswer' && alertMacOnly(p) && BOUND_PICKS.includes(String(p?.choice))) // T13: a bound client's Revoke or Allow this program
export const BOUND_PICKS = ['Revoke', 'Allow this program']
// a workspace Recording mode hides is none to a caller outside it (an agent of another workspace; a trusted client, with
// none of its own: clientHidden), in a missing one's words
export const hiddenNo = (me: string | undefined, ws: Workspace | undefined, ref: string) => {
  if (ws && ws.id !== me && phoneMod.hidden(ws)) throw new Error(`no workspace ${ref}`)
}
// from: FROM's (whoCalls'), caller: CALLER's; the other one an RPC says only makes it stricter
export const notAgent = (p: Params, what: string) => {
  if (core.agentCaller(p.from) ?? core.agentCaller(p.caller)) throw new Error(`an agent can't ${what}: it's the user's (ask them)`)
}
// a sandboxed agent's calls: what it starts is sandboxed too, and nothing of its own runs outside the sandbox: no
// terminal (a shell tab or workspace, keys or a send into one, a ! line that Claude Code or Codex runs as a command), no
// Run ▾ action (its script reads the worktree the agent writes). A command it asks for runs once you allow it (tabNew's
// cmdAsk). ponytail: the Done check's scripts, a scheduled task's agent (its profile's sandbox) and git hooks a repo keeps
// in its tree (husky's core.hooksPath) still run outside it, as the user
// the editor's and Changes' writes (files.ts): the daemon's own, outside any sandbox and any agent's permission prompts
const FILE_EDITS = new Set(['fileWrite', 'fileNew', 'fileMove', 'fileCopy', 'fileRm', 'fileUndo', 'hunkUndo', 'hunkRedo'])
// S7: what runs a file it wrote as a page or a program: its default app, or a browser (its page's scripts, on file://)
const fileApp = (app: unknown) => app === 'default' || (typeof app === 'string' && Object.hasOwn(core.BROWSERS, app))
const GIT_PATH = /(^|[\\/])\.git([\\/]|$)/i // .git/config, .git/hooks: what git runs as you
// what a message typed into an agent may not hold (boxNo's, a client's without cmd: clientNo): editing keys and other
// controls (arrows, Backspace, ⌃U…: with them `a!`, ←, ⌫ leaves a ! first, in one call or over several; core's noKeys
// strips them before typing, C1's too, so \x01!cmd would land as !cmd), and a ! line (claude's and codex's command mode)
export const bangNo = (text: string, name: string) =>
  /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text) ? `send editing keys into ${name} (they could make a ! line its agent runs as a command)` : /(?:^|[\r\n])[ \t]*!/.test(text) ? `send a ! line (${name}'s agent runs it as a command)` : undefined
function boxNo(method: string, p: Params) {
  if (!core.boxedCaller(p.caller) && !core.boxedCaller(p.from)) return
  const no = (what: string) => {
    throw new Error(`a sandboxed agent can't ${what}: it would run outside its sandbox (ask the user)`)
  }
  if (method === 'tabNew' && (p.kind === 'shell' || (!p.kind && !(typeof p.cmd === 'string' && p.cmd.trim()) && (!p.preset || p.preset === 'shell')))) no('open a terminal')
  if (method === 'wsNew' && (p.preset || core.state.settings?.agent) === 'shell') no('open a terminal') // a race's: refused as no agent (wsFan)
  if (method === 'quickNew' && p.kind !== 'browsers') no('open a terminal') // S5: a Terminals workspace's
  if (method === 'openIn' && p.file && fileApp(p.app)) no('open a file in a browser or with its default app') // S7
  if ((method === 'tabNew' || method === 'wsNew' || method === 'wsFan') && p.sandbox !== false) p.sandbox = true // false: agentNo's refusal; an agent without one (grok…): modelCheck's
  // a fork starts what its workspace's resumable claude tab is (its mode, its sandbox), else a terminal: a sandboxed one's own
  // workspace's only (agentNo's; hidden: none, first), and only into a sandbox
  if (method === 'wsFork') (ws => (hiddenNo(core.agentCaller(p.from), ws, String(p.id ?? '')), ws.id === core.agentCaller(p.from) && core.forkAgent(ws.id)?.sandbox !== true && no('fork a workspace into a terminal or an agent outside a sandbox')))(core.findWs(String(p.id ?? '')))
  if (method === 'run') no('start a Run ▾ action')
  if (method === 'tabConsult' && !wrapBin()) no('consult another agent here: no OS sandbox on this computer to run it in (laki_consult reads in one)') // S27: consultBox's
  if (method === 'device' && handOp(p.op)) no("click or type in other apps (Laki's Accessibility, not its sandbox's; the simulator is fine)")
  if (method === 'device' && (p.op === 'windows' || (p.op === 'shot' && String(p.app ?? '').trim()))) no("see other apps' windows (Laki's Screen Recording, not its sandbox's; the simulator is fine)")
  if (method === 'wsUpdate') no('update a branch through Laki (the merge and its git hooks run outside its sandbox)')
  if (method === 'projectAdd') no('add a project (a repo it made, its hooks and config run as you once a workspace starts there)')
  if (method === 'wsToProject') no('make a folder a project (its hooks and config run as you once a workspace starts there)') // projectAdd's
  if (method === 'tabReopen') no('reopen a closed tab (a terminal, or an agent outside its sandbox)')
  if (method === 'wsRestore') no('restore a workspace (its tabs start again as they were, terminals and their profiles too)')
  if (FILE_EDITS.has(method)) no('change files through Laki (the daemon writes them, not its sandbox)')
  if (method === 'wsRm' || method === 'projectRm' || method === 'scheduleRm') no(`remove a ${method === 'wsRm' ? 'workspace' : method === 'projectRm' ? 'project' : 'scheduled task'}`)
  if (method === 'send' || method === 'input') {
    const tab = core.resolveTarget(String((method === 'send' ? p.target : p.tab) ?? ''))
    if (!(tab.kind === 'agent' && core.tracked(tab))) no(method === 'send' ? `send into ${tab.name}, a terminal` : `type into ${tab.name}, a terminal`)
    const why = bangNo(String((method === 'send' ? p.text : p.data) ?? ''), tab.name)
    if (why) no(why)
  }
}
// a new tab's or workspace's agent: its profile's, else what it names; none: wsNew's default agent, tabNew's a shell (tabSpec)
const agentOf = (p: Params, tab: boolean) => (name => (name ? core.presetNamed(name)?.agent ?? name : ''))(typeof p?.preset === 'string' && p.preset ? p.preset : tab ? '' : core.state.settings?.agent || 'claude')
const NEW_KEYS = new Set(['caller', 'from', 'fromTab', 'project', 'ws', 'preset', 'cmd', 'prompt', 'name', 'base', 'branch', 'on', 'local', 'another', 'model', 'effort', 'perm', 'fast', 'subagents', 'sandbox', 'issue', 'issueParts', 'pr', 'place', 'named', 'guessed', 'link', 'linked', 'vars', 'startAt', 'beside', 'edge', 'focus', 'agent', 'noSetup', 'task', 'why'])  // why: a bot's, one more on a taken issue (A195), anyone else's ignored; agent: who started it, as said (Laki AI's laki_new_workspace); noSetup: its setup script skipped; task: a bot's task's id (A117), anyone else's dropped
const newOk = (tab: boolean) => (p: Params) => {
  const extra = Object.keys(p ?? {}).find(k => !NEW_KEYS.has(k))
  if (extra) return extra
  if (typeof p?.cmd === 'string' && p.cmd.trim()) return 'a command'
  if (typeof p?.prompt === 'string' && bangLine(p.prompt)) return "a command (a line that starts with ! is the agent's shell)" // as sendOk's
  const agent = agentOf(p, tab)
  if (!isAgent(agent)) return agent ? `${agent}: not an agent` : 'a shell'
  // clientNo's rule: its pick, else its profile's mode or flags; a profile that runs outside its sandbox
  const preset = typeof p?.preset === 'string' && p.preset ? p.preset : undefined
  if (core.startsAskless({ preset: preset ?? agent, perm: typeof p?.perm === 'string' ? p.perm : undefined, sandbox: p?.sandbox === false ? false : undefined })) return `a mode ${core.askless()}` // A83: codex's Accept edits in its sandbox aside (codexBoxed)
  if (p?.perm !== undefined && typeof p.perm !== 'string') return 'perm: a mode'
  return p?.sandbox === false || core.presetNamed(preset)?.sandbox === false ? 'no sandbox' : ''
}
// a ! line, or one once its controls are gone (core.typeInto strips them: \x01!id, \x1b[A!id land as !id): bangNo's
const bangLine = (text: string) => !!bangNo(text, '') || /(?:^|[\r\n])[ \t]*!/.test(core.noKeys(text))
// a message to an agent: whole (no keys without Enter, which could build one in pieces), and not its shell mode (a line
// that starts with ! runs as a command in claude, codex and agy, with no ask)
const sendOk = (p: Params) => {
  let t: Tab
  try {
    t = core.resolveTarget(String(p?.target ?? ''))
  } catch (e) {
    return (e as Error).message
  }
  if (!core.tracked(t)) return "a shell's (only an agent's)"
  if (p?.enter === false) return 'keys without Enter'
  if (core.tabNeverAsks(t)) return `${t.name} runs in a mode that never asks` // clientNo's without yolo
  return bangLine(String(p?.text ?? '')) ? "a command (a line that starts with ! is the agent's shell)" : '' // any line: without bracketed paste each goes as its own
}
// M14: No, and say why, at Answer only (a phone, Telegram, Slack): words to the agent, so only with the no its menu shows now
// (the choice named: core.answer refuses another by then), SAY_MAX of them, none its shell would run
export const SAY_MAX = 500
export function saysNo(p: { tab?: unknown; n?: unknown; label?: unknown; say?: unknown; note?: unknown /* C48 */ }): string {
  if (p?.say === undefined || p.say === null || p.say === '') return ''
  if (typeof p.say !== 'string') return 'say: words'
  if (!p.say.trim()) return ''
  const ask = core.sessions.get(String(p.tab ?? ''))?.ask()
  const no = ask && denyOf(ask)
  const with_ = p.note === true && ask?.options.some(o => o.n === p.n && o.label === p.label && notable(ask, o.label))
  if (!with_ && (!no || p.n !== no.n || p.label !== no.label)) return 'words go with a no only (anything else is a message to the agent)'
  if (HIDDEN.test(p.say)) return "words with characters nobody would see (a direction, zero-width or control one): type them again" // S49: what the agent reads is what you read
  if (p.say.trim().length > SAY_MAX) return `${SAY_MAX} characters at most`
  return bangLine(p.say) ? "a command (a line that starts with ! is the agent's shell)" : ''
}
const WS_SET = new Set(['id', 'name', 'color', 'pinned', 'railPin', 'from', 'asked'])
// what some say, checked (the rest of gates.ts' ANSWER_OK as they are)
export const ANSWER_SAYS: Record<string, (p: Params) => string> = {
  send: sendOk,
  laterAdd: p => sendOk({ target: p?.target ?? p?.tab, text: p?.text }), // a send's, later
  laterSet: p => (l => (l ? sendOk({ target: p?.tab ?? l.tab, text: p?.text ?? l.text }) : ''))(core.state.laters?.find(x => x.id === p?.id)),
  answer: saysNo, // M14
  wsNew: newOk(false),
  tabNew: newOk(true),
  wsSet: p => Object.keys(p ?? {}).find(k => !WS_SET.has(k)) ?? '',
  alertAnswer: p => (alertMacOnly(p) ? (p?.choice === 'Undo turn' ? 'Undo in Laki on your Mac' : 'raise a spend cap or use a plan-limit reset') : ''), // the Mac's choices: cap.ts' that raise it, accounts.ts usageReset's Use reset
  // Needs you › Unanswered: Dismiss, or one of its choices; your own words are a message to the agent, a project's days its setting
  unanswered: p => (p?.project !== undefined ? "a project's setting" : p?.dismiss === true || core.state.unanswered?.find(u => u.id === p?.id)?.options.some(o => o.replace(/\s+/g, ' ').trim() === String(p?.answer ?? '').replace(/\s+/g, ' ').trim()) ? '' : 'your own words (a message to the agent)'),
}
// Shift-Tab moves a tab to a mode that asks less (tabMode's key). As a terminal sends it: CSI Z with any parameters, or a
// Tab by CSI u or modifyOtherKeys. keyTail: per tab, an agent's keys that end in the start of one, so \x1b then [Z in two
// calls is refused too; a plain Esc goes through, only what would finish the key doesn't. Only input moves it: a send may
// just be queued, and queueNow's Esc is one the agent asked for.
// ponytail: these bytes only. A key rebound in claude's keybindings.json, a slash command typed (/permissions), and an
// agent with a shell posing as a process in no tab get past it; per-tab tokens are the real fix (AGENT_NO's note)
const SHIFT_TAB = /\x1b\[(?:[\d:;]*Z|9[\d:]*;[\d:;]*u|27;\d+;9~)/ // 9[\d:]*: kitty's alternate keys (9:9;2u)
const KEY_START = /\x1b(?:\[[\d:;]*)?$/
const keyTail = new Map<string, string>()
function shiftTabNo(p: Params, tab: string, text: string, keep = true) {
  const all = (keyTail.get(tab) ?? '') + text
  if (SHIFT_TAB.test(all)) notAgent(p, 'change a permission mode')
  if (!keep) return
  const start = KEY_START.exec(all)?.[0]
  if (start) keyTail.set(tab, start)
  else keyTail.delete(tab)
}
// what goes to a terminal is a string: the checks here read String(x), and node-pty writes an array as its bytes
// ([27, 91, 90] is "27,91,90" to a pattern and Shift-Tab to the agent), so anything else is refused before them
export function stringOnly(v: unknown, what: string) {
  if (typeof v !== 'string') throw new Error(`${what} must be a string`)
}
// a /laki comment's task (T4): a login it lists that the task as it is doesn't
const newLogin = (p: Params) => {
  const was = new Set(core.state.schedules?.find(x => x.id === p?.id)?.trigger?.logins ?? [])
  const t = p?.trigger as { logins?: unknown } | undefined
  return Array.isArray(t?.logins) && t.logins.some(x => !was.has(String(x).trim().replace(/^@/, '').toLowerCase()))
}
// S16: what an agent reads of a workspace through the daemon (its files and their list, a database, a diff, its commits,
// blame, kept turns, its PR's files; its storage folder's too): its own, or a worker it started (laki new from its tab:
// crossAsk's rule, the orchestrator's laki diff), as its sandbox reads no other worktree (wrap.ts denies the data
// folder). All FROM: the caller is its process's (whoCalls), never a from it typed. files: no project's root (T17); #8's
// canvas calls and F171's artMark write too, its own workspace's only
const OWN_READS = new Set(['shared', 'wsOverview', 'canvasRead', 'canvasComments', 'canvasPut', 'canvasRm', 'canvasMove', 'canvasKeep', 'canvasExport', 'canvasShot', 'flowDraft', 'files', 'fileSearch', 'fileRead', 'coverage', 'dbRead', 'artifactList', 'artMark', 'artifactsFor', 'artifactRead', 'diff', 'commitDiff', 'commits', 'blame', 'turnDiff', 'turnList', 'prFile', 'prDiff', 'prFiles', 'sourceGuess', 'wsPeek', 'wsStat', 'splitPlan', 'overlapCheck', 'prLog', 'prArtifacts', 'fileWeb', 'consultList', 'reviewAgentNotes'])
// a workspace's thing an agent acts on (a share, a tunnel, a run, an extension's Always there): its own workspace's or a
// worker's it started (laki new from its tab); Recording mode's hidden one is none (hiddenNo, first)
export const ownWs = (me: string, ws: Workspace | undefined, ref: string) => (hiddenNo(me, ws, ref), !!ws && (ws.id === me || ws.from === me))
function readsOwn(method: string, p: Params, me: string) {
  const no = () => new Error("an agent can read its own workspace's files, diffs and turns only (and a worker's it started)")
  // Recording mode's hidden one is none (hiddenNo, first: no refusal tells it's there); a tab names its workspace too
  // (turnDiff reads the tab's, whatever ws says): each one said is checked
  const check = (ref: string, ws: Workspace) => (hiddenNo(me, ws, ref), ws.id === me || ws.from === me)
  if (method === 'shared' && p.scope === 'task' && p.ws === undefined) return // W55: its own workspace's task, by the daemon (mailbox.ts taskOf)
  if (method === 'wsOverview') return // F279: names none: its rows are its own and its workers' alone (branchRows.ts)
  if (method === 'files' && p.project !== undefined) throw no()
  if (method === 'wsPeek') p = { ws: p.id } // its workspace by id
  if ((p.ws !== undefined || p.tab === undefined) && !check(String(p.ws ?? ''), core.findWs(String(p.ws ?? '')))) throw no()
  if (p.tab !== undefined && !check(String(p.tab), core.findWs(core.findTab(String(p.tab)).workspace))) throw no()
}
const PLAN_OWN = new Set(['planEdit', 'planFile', 'planFilePath', 'planFileRm', 'planGet', 'planList', 'planNew', 'planRm', 'planSave', 'planUndo', 'planUpload', 'planWrite'])
// E27: a field of a projectSet or a wsSet that isn't an agent's to change (one nobody listed among them)
const notOurs = (method: string, p: Params) => Object.keys(p ?? {}).find(k => p[k] !== undefined && !['id', 'from', 'caller'].includes(k) && !(method === 'wsSet' ? AGENT_WS_OK : AGENT_PROJECT_OK).has(k))
export function agentNo(method: string, p: Params) {
  if (method === 'input') stringOnly(p.data, 'data')
  if (method === 'send') stringOnly(p.text, 'text')
  boxNo(method, p)
  if (method === 'settingsSet' && (remoteNo(method, p) || agentSettingsNo(p))) notAgent(p, 'change that setting')
  else if (method === 'scheduleSet' && (o => !!o && typeof o === 'object' && 'kind' in o && o.kind === 'cmd')(p?.onlyIf)) notAgent(p, "set a command as a scheduled task's run condition (it runs as the user)") // T3: the built-in conditions are fine
  else if (method === 'wsArchive' && p?.allowLose) notAgent(p, "archive a workspace whose uncommitted files git can't keep") // R109
  else if (method === 'scheduleSet' && p?.check !== undefined) notAgent(p, "set or drop a scheduled task's check (its script runs as the user)")
  else if (method === 'scheduleSet' && newLogin(p)) notAgent(p, 'add a login that may start a scheduled task by a /laki comment') // its own gh login and the ones you listed are fine
  else if (method === 'scheduleSet' && p?.maxMinutes === 0 && core.state.schedules?.find(x => x.id === p.id)?.maxMinutes !== 0) notAgent(p, "turn off a scheduled task's time limit (settings.scheduleMaxMinutes is the user's too)") // T8: 1 to 1440 minutes is fine; a task already without one, sent back as it is, too
  else if (method === 'scheduleSet' && p?.maxUsd !== undefined && (was => was !== undefined && !(typeof p.maxUsd === 'number' && p.maxUsd > 0 && p.maxUsd <= was))(core.state.schedules?.find(x => x.id === p.id)?.maxUsd)) notAgent(p, "raise or clear a scheduled task's spend limit (lower is fine)") // C25
  else if (method === 'updateIdle' && p.on !== false && core.agentCaller(p.caller) && (core.state.settings?.updateCheck === false || (core.state.settings?.updateDelay ?? 0) > 0)) throw new Error("an agent can't update Laki while Check for updates is off or an Update delay is set: it's the user's (ask them)") // its caller, not from (CALLER)
  else if (method === 'projectSet' && (p.config !== undefined || p.memory !== undefined || p.inRepo !== undefined)) notAgent(p, `change a project's ${p.config !== undefined ? 'scripts, env and settings' : p.memory !== undefined ? 'memory list (laki memory add adds to it)' : 'notes and memory place (in its repo or in Laki)'}`)
  else if ((method === 'wsSet' || method === 'projectSet') && p.private !== undefined) notAgent(p, 'change what Recording mode hides')
  else if (method === 'projectSet' && p.muted !== undefined) notAgent(p, "mute or unmute a project (what reaches the user: theirs)")
  else if (method === 'wsSet' && p?.cap !== undefined && capRaises(p.id, p.cap)) notAgent(p, 'raise or remove a spend cap') // a lower one is fine
  else if ((method === 'projectSet' && p?.cap !== undefined) || (method === 'presetSave' && p.set && typeof p.set === 'object' && 'cap' in p.set)) notAgent(p, "change a project's or a profile's spend cap")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'net' in p.set) notAgent(p, "change a profile's network (what its sandbox lets it reach)")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'envAllow' in p.set) notAgent(p, "let secret-looking variables through to agents")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'wrap' in p.set) notAgent(p, "change a profile's wrapper sandbox")
  else if (method === 'projectSet' && p.allow !== undefined) notAgent(p, "change a project's auto-answer rules (what Laki allows for every agent: the user's, in Settings)")
  else if (method === 'projectSet' && p.alwaysAsk !== undefined) notAgent(p, "change what a project always asks for (the user's, in Settings)")
  else if (method === 'projectSet' && (p.mcpRules !== undefined || p.teamMessages !== undefined || p.chatHistory !== undefined || p.seps !== undefined)) notAgent(p, `change a project's ${p.mcpRules !== undefined ? 'MCP tool rules' : p.teamMessages !== undefined ? 'Messages between agents' : p.chatHistory !== undefined ? 'Agents may search its past chats' : 'sidebar groups (what a new workspace there starts with)'} (the user's)`) // S81
  else if (method === 'projectSet' && p.paths !== undefined) notAgent(p, "change which folders of the repo a project is (the user's, in Settings)")
  else if (method === 'projectSet' && p.envAllow !== undefined) notAgent(p, 'let secret-looking variables through to a project')
  else if (method === 'projectSet' && p.costWarn !== undefined) notAgent(p, "change a project's cost warning (the user's, in Settings)")
  else if (method === 'projectSet' && p.keepRunning !== undefined) notAgent(p, "change whether a host's tabs keep running (the user's, in Settings)")
  else if (method === 'wsSet' && p.important !== undefined) notAgent(p, 'mark a workspace important (its asks come as cards over every app: the user picks which)')
  else if (method === 'botAnswer') notAgent(p, "answer a bot's question")
  else if (method === 'projectTrust' && p.hash !== undefined) notAgent(p, "trust a project's .laki.json")
  else if (method === 'memoryAdd' && p.auto === false) notAgent(p, "add to a project's memory as the user's (laki memory add without --mine keeps it as learned)")
  else if (method === 'input' && core.asking(String(p.tab))) notAgent(p, 'type into a tab that asks something')
  else if (method === 'input' && core.agentCaller(p.from)) shiftTabNo(p, String(p.tab), String(p.data ?? ''))
  else if (method === 'send' && core.agentCaller(p.from)) {
    const id = core.resolveTarget(String(p.target ?? '')).id
    shiftTabNo(p, id, core.noKeys(String(p.text ?? '')), false) // send strips escapes, but its text can finish an Esc that input left
    if (p.mode === 'interrupt' || p.mode === 'steer') keyTail.set(id, '\x1b') // #4: either may press Esc for the agent, as queueNow's
  }
  else if (method === 'queueNow' && core.agentCaller(p.from)) keyTail.set(core.resolveTarget(String(p.tab ?? '')).id, '\x1b') // it presses Esc for the agent
  else if (method === 'tabMode') notAgent(p, 'change a permission mode')
  else if (method === 'tabDraft') notAgent(p, "read or change what the user is typing")
  else if (method === 'prAct' && (p.act === 'approve' || p.act === 'close' || p.act === 'merge' || p.act === 'revert' || p.act === 'ci' || p.act === 'nudge')) notAgent(p, p.act === 'ci' ? "approve a fork PR's held CI runs as you (its code would run in your CI)" : p.act === 'nudge' ? 'ask reviewers again as you' : `${p.act} a PR as you${p.act === 'merge' ? ' (turn on Merge when green yourself)' : ''}`) // S3: merge too: code into the base with no one reading it
  else if (method === 'wsSet' && ['autoFix', 'autoReview', 'autoMerge', 'autoLand'].some(k => p[k] !== undefined)) notAgent(p, "turn a workspace's PR switches on or off (Fix CI, Address reviews, Merge when green: the user's, in the status bar)")
  else if ((method === 'projectSet' || method === 'wsSet') && notOurs(method, p)) notAgent(p, `change a ${method === 'wsSet' ? 'workspace' : 'project'}'s ${notOurs(method, p)}`) // E27: after the ones above, which say more
  else if (method === 'prDraft' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can draft or ready its own workspace's PR only")
  else if ((method === 'prAttach' || method === 'prDetach' || method === 'prLabel') && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can attach, detach or label its own workspace's PR only") // S5
  else if (method === 'shipBody' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can update its own workspace's PR description only") // S5; replace: never an agent's (ship.ts)
  else if (method === 'portKill' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can stop what listens in its own workspace only") // S5
  else if (method === 'tabReopen' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error('an agent can reopen a closed tab in its own workspace only')
  else if (method === 'prThreads' && p.all === true) notAgent(p, "read everyone's PR comments (only trusted reviewers' go to agents)")
  // A83: what never asks (bypass, approvals off), whichever way the call came; codex's Accept edits in its sandbox aside
  else if ((method === 'wsNew' || (method === 'tabNew' && typeof p.preset === 'string' && p.preset)) && core.startsAskless({ preset: typeof p.preset === 'string' && p.preset ? p.preset : undefined, perm: typeof p.perm === 'string' ? p.perm : undefined, sandbox: p.sandbox === false ? false : undefined })) notAgent(p, `start an agent ${core.askless()}`)
  else if ((method === 'wsNew' || method === 'tabNew') && p.sandbox === false) notAgent(p, "start an agent outside its profile's sandbox")
  else if (method === 'ship' && ((p.allowSecrets !== undefined && p.allowSecrets !== false) || p.allowHooks !== undefined)) notAgent(p, p.allowHooks !== undefined ? "let Ship run the hooks the branch changed (the user's yes)" : 'ship past the secret check (the user says what is not a secret)')
  else if (method === 'aiAsk' && String(p.chat ?? '').startsWith('widget:')) notAgent(p, "ask in an extension's page chat (what Laki AI changes there stays on)")
  else if (method === 'tunnelStart' && p.host !== undefined) notAgent(p, 'make a permanent tunnel (a public address that stays, a DNS record of yours)')
  else if (method === 'tabSet' && p.clip !== undefined) notAgent(p, 'let a tab copy to the clipboard (the user answers that)')
  else if (method === 'tabSet' && fromTab(p.from) !== p.id) notAgent(p, p.alias !== undefined ? "name another agent's tab (laki name names your own)" : "rename, color or mute a tab that isn't its own") // an alias: else it could take a name and its messages; S11: the rest too (a muted tab's asks go unseen)
  else if (FILE_EDITS.has(method) && core.agentCaller(p.from)) {
    // S2: its own workspace's files (it writes those itself anyway), never git's own: another's is the user's to change
    if (core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error("an agent can change files in its own workspace only (ask the user)")
    if ([p.path, p.to].some(x => GIT_PATH.test(String(x ?? '')))) throw new Error("an agent can't change a workspace's .git through Laki")
  }
  else if (PLAN_OWN.has(method) && core.agentCaller(p.from)) {
    // its own project's specs and brainstorms only (none named: planList's are its own project's)
    const mine = core.findWs(core.agentCaller(p.from)!).project
    if (method === 'planList' && p.project === undefined) p.project = mine
    else if (core.findProject(String(p.project ?? '')).id !== mine) throw new Error("an agent can read and write its own project's specs only")
  }
  else if ((method === 'fileSave' || method === 'imageSave') && core.agentCaller(p.from) && p.ws !== undefined && p.ws !== core.agentCaller(p.from)) throw new Error("an agent can keep a file in its own workspace's folder only") // none: _global (laki new --image)
  else if (method === 'wsUpdate' && core.agentCaller(p.from) && core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error('an agent can update its own workspace only')
  else if (method === 'wsFork' && core.agentCaller(p.from) && (me => (ref => (ws => (hiddenNo(me, ws, ref), ws.id !== me))(core.findWs(ref)))(String(p.id ?? '')))(core.agentCaller(p.from)!)) throw new Error('an agent can fork its own workspace only')
  else if (method === 'prFix' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can send its own workspace's PR fixes to its agent only (and a worker's it started)") // a prompt into another's agent
  else if (method === 'briefCheck' && core.agentCaller(p.from) && p.ws && core.findWs(String(p.ws)).id !== core.agentCaller(p.from)) throw new Error("an agent can tick its own workspace's spec only")
  else if (method === 'wsSpend' && core.agentCaller(p.from) && core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error("an agent can read its own workspace's spend only")
  else if (method === 'progress' && core.agentTab(p.from) && core.agentTab(p.from)!.id !== p.tab) throw new Error('an agent reports progress for its own tab only') // S64: another's plan is what the to-do nudge would type into it as Laki's
  else if (OWN_READS.has(method) && core.agentCaller(p.from)) readsOwn(method, p, core.agentCaller(p.from)!)
  else if (method === 'logs' && core.agentCaller(p.from) && !String(p.key ?? '').startsWith('widget:') && !(k => k.startsWith('ws:') && (ref => ownWs(core.agentCaller(p.from)!, core.findWs(ref), ref))(k.slice(3)))(String(p.key ?? ''))) throw new Error("an agent can read its own workspace's log only (and a worker's it started)") // new (every wsNew's asks) neither; an unknown one: findWs' no workspace, as a hidden one's (hiddenNo)
  else if (method === 'tabSleep' && core.agentTab(p.from) && (t => t.parentTab !== core.agentTab(p.from)!.id || t.userTouched)(core.findTab(String(p.tab ?? '')))) throw new Error("an agent can put to sleep only the helper tabs it opened, and none the user typed in: the rest are the user's")
  else if (method === 'tabClose' && core.agentCaller(p.from) && core.findTab(String(p.id ?? '')).workspace !== core.agentCaller(p.from)) throw new Error('an agent can close tabs in its own workspace only')
  else if (method === 'shareStop' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.state.workspaces.find(w => w.id === core.resolveTarget(String(p.tab ?? '')).workspace), String(p.tab ?? ''))) throw new Error("an agent can stop sharing its own workspace's tabs only")
  else if (method === 'tunnelStop' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can stop its own workspace's tunnels only")
  else if (method === 'widgetGrantRm' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can take back an extension's Always in its own workspace only")
  else if (method === 'openIn' && p.file && fileApp(p.app)) notAgent(p, `open a file ${p.app === 'default' ? 'with its default app' : 'in a browser'} (a page it wrote would run outside Laki; laki show opens it in the viewer)`) // S7: a browser too
  else if (method === 'sim' && /^android:(?!emulator-\d+$)/.test(String(p.device ?? ''))) notAgent(p, 'drive a phone on USB or Wi-Fi (an emulator is fine)')
  else if (method === 'sim' && /pair/.test(String(p.op ?? ''))) notAgent(p, 'pair a phone over Wi-Fi')
  else if (AGENT_NO[method]) notAgent(p, AGENT_NO[method])
}
// S7: what Recording mode keeps from an agent in another workspace: the state's private rows, a private workspace's
// kept turns (their prompts, their diffs) and its diff (laki diff, MCP's laki_diff and laki://ws/<id>/diff); its files,
// database, commits, blame and artifacts by readsOwn's hiddenNo (OWN_READS), its screen and a send by crossAsk's
const RECORDED = new Set(['state', 'turnList', 'turnDiff', 'diff'])
export const turnsSeen = (p: Params) => {
  const me = core.agentCaller(p?.from)
  if (!me) return
  // resolved as the method resolves it (findWs, findTab: an id's unique prefix too), else a prefix would pass unseen
  let ws: Workspace | undefined
  try {
    ws = p?.ws !== undefined ? core.findWs(String(p.ws)) : core.findWs(core.findTab(String(p?.tab ?? '')).workspace)
  } catch {} // none: the method's own error says so
  hiddenNo(me, ws, String(p?.ws ?? p?.tab ?? ''))
}
// S7: the state too while Recording mode hides something (only then: every laki ls would pay the lookup)
export const takesFrom = (method: string) => FROM.has(method) || (RECORDED.has(method) && !!core.state.settings?.recording && (core.state.workspaces.some(w => w.private) || core.state.projects.some(x => x.private)))
// #1: an agent's send goes to agents (agent: true, as MCP's laki_send), or into a terminal of its own workspace, which is
// then the agent's (core.agentTyped): what it runs there isn't yours. Another workspace's terminal is refused before any
// ask. Yours gives it back
// a new workspace's prompt, yours (no agent's tab asked: byCaller's from; no agent said, as MCP and Laki AI do), into
// your prompts' history
export const yours = <T extends { from?: string; agent?: string; prompt?: string; byClient?: string; project?: string }>(p: T) => (p.from || p.agent || p.byClient || core.promptKeep(p.prompt, { project: p.project }), p) // T1: a trusted client's isn't yours either
export function agentSend(p: Params) {
  const tab = core.resolveTarget(String(p.target ?? ''))
  const by = core.agentCaller(p.from)
  if (by) delete p.steer // your own words only; an agent's goes into a running turn as soon (R165): never past one of yours, never as yours, and looked at for a menu before its paste and its Enter
  if (p.byClient) {
    // T1: a client's too (vars: agent variables are Laki's own sends', never an RPC's); to an agent it's an agent's message,
    // so core.send refuses a tab that asks as it types (no gap after a check); a terminal (cmd) not while its agent asks
    delete p.steer
    delete p.vars
    if (core.tracked(tab)) p.agent = true
    else if (core.asking(tab.id)) throw new Error(`${tab.name} is asking the user something: only they answer it`)
  }
  if (!by) {
    core.youTyped(tab.id, String(p.text ?? ''), false, p.enter !== false)
    if (p.enter !== false && !p.by && !p.byBot && !p.byClient) wakeOff(tab.id), typedOff(tab.id) // A36, A118
    if (p.enter !== false && !p.by && !p.byBot && !p.byClient && core.tracked(tab)) core.promptKeep(p.text, tab.workspace) // a prompt you sent an agent (not an insert, a command, Laki AI's or a side chat's: by)
  }
  else if (core.tracked(tab)) p.agent = true
  else if (tab.workspace !== by) throw new Error(`${tab.name} isn't an agent, and it's in another workspace: an agent's messages go to agents only (ask the user to run it there)`)
  else core.agentTyped(tab.id)
}
// keys: an agent's into a terminal of its own workspace make it the agent's (as a send does); yours give it back
export function typed(p: Params, tab: string, data: string) {
  if (core.agentCaller(p.from)) core.agentTyped(tab)
  else {
    if (/(?:^|[^\x1b])\r$/.test(data) && core.rtOf(tab).status === 'idle') wakeOff(tab) // A36: a prompt of yours; not a key to its ask
    if (/(?:^|[^\x1b])\r$/.test(data) && !core.asking(tab)) typedOff(tab) // A118
    core.youTyped(tab, data, true)
  }
}
// keys (input) ask as a send does, a terminal attached to as a screen read; an event (emit, #3) with another workspace's
// ws: its workflows and extensions run there, so it asks as a send does (target: the event, text: its data)
// a workspace as findWs takes it (an id's start too), else by its name: the one the call goes to
export const wsRef = (ref: string) => {
  try {
    return core.findWs(ref).id
  } catch {
    return core.state.workspaces.find(w => w.name === ref)?.id
  }
}
