// An agent's asks of the user before the call runs (out of main.ts): a profile changed (presetAsk), something removed or
// exposed (rmAsk, exposeAsk, wsRmAsk), a workspace you named renamed (renameAsk), another app's window looked at
// (windowAsk), a command in a new terminal tab (cmdAsk). Each a card in Laki's window (widgets.ts answered); no window
// open, no answer or a no: refused. The user's own calls (no agent caller) never ask
import { randomBytes } from 'node:crypto'
import { HIDDEN, handOp } from '../shared/types.ts'
import * as core from './core.ts'
import { handWindow, windowFor } from './device.ts'
import { answered } from './widgets.ts'

// a call's params as the request has them (JSON): each read narrowed where it's used
export type Params = Record<string, unknown>
// a call's from (an agent's tab: { ws, tab }), as its request has it
export const fromTab = (f: unknown) => (f && typeof f === 'object' && 'tab' in f ? f.tab : undefined)

// laki preset from an agent's tab: a profile's args and env run in every tab started on it (a mode that never asks too),
// so the user says yes in the app first, the whole profile shown; once only (no Always)
export async function presetAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const name = String(p.name ?? '')
  const what = p.rm ? 'remove' : p.add ? 'add' : 'change'
  if (!core.clients.size) throw new Error(`to ${what} a profile the user says yes in Laki's window, and it isn't open: ask them to do it in Settings › Agents & profiles`)
  const was = core.presets().find(x => x.name === name)
  // the whole of it, never cut: a long value (a model's name) would push a mode that never asks out of sight
  const set = p.set && typeof p.set === 'object' ? p.set : {}
  const whole = JSON.stringify(p.rm ? (was ?? { name }) : { ...(was ?? { name, agent: 'claude' }), ...set }, null, 2)
  const text = p.rm || !Object.keys(set).length ? whole : `What changes:\n${JSON.stringify(set, null, 2)}\n\nThe profile then:\n${whole}`
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(w => w.id === by)?.name ?? by
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'preset', agent, from: ws, to: '', target: `${what} the profile ${name}`, text, ws: by, tab: fromTab(p.from) })
  if (how !== 'once') throw new Error(`${what} the profile ${name}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}
// S2: an agent's laki rm (a workspace, a project, a scheduled task): the user says yes in the app first, what goes with
// it shown; once only. A worker it started itself (laki new from its tab) it may delete unasked, as it may write to it
export async function rmAsk(p: Params, what: string, text: string, cross: 'remove' | 'expose' = 'remove') {
  const by = core.agentCaller(p.from)
  if (!by) return
  if (!core.clients.size) throw new Error(`to ${what.replace(/\?$/, '')} the user says yes in Laki's window, and it isn't open: ask them to do it`)
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(w => w.id === by)?.name ?? by
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross, agent, from: ws, to: '', target: what, text, ws: by, tab: fromTab(p.from) })
  if (how !== 'once') throw new Error(`${what}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}
// S7: an agent's Expose to the world: the project's `expose` (who gets in) is the rule when it has one (remote.ts holds
// every caller to it); without one, the user says yes in the app first, who and how long shown; once only
export async function exposeAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const ws = core.findWs(String(p.ws ?? ''))
  if (core.projectConfig(ws).expose?.trim()) return
  const port = Number(p.port)
  const mails = Array.isArray(p.mails) ? p.mails.map(String).filter((m: string) => m.trim()) : []
  const hours = Number(p.hours ?? 8)
  await rmAsk(p, `Expose localhost:${port} to the world?`, `${mails.length ? `Only ${mails.join(', ')} (Cloudflare emails each a code)` : 'Anyone with the link'}, ${hours ? `for ${hours} hour${hours === 1 ? '' : 's'}` : 'until you stop it'}: ${ws.name ?? ws.id}'s :${port} at a public address.`, 'expose')
}
// S11: --asked is the agent's own word. Its rename of a workspace you named asks you; said yes, it's asked
export async function renameAsk<P extends Params>(p: P): Promise<P> {
  if (!core.agentCaller(p.from)) return p
  const { asked: _, ...q } = p
  const w = q.name === undefined ? undefined : core.findWs(String(q.id ?? ''))
  if (!w?.named || !p.asked || !String(q.name ?? '').trim() || q.auto) return q as P // no --asked: core's refusal says how
  await rmAsk(p, `rename the workspace ${w.name ?? w.id} to ${String(q.name).trim().slice(0, 80)}`, 'You named it, so its name stays unless you say so.')
  return { ...q, asked: true } as unknown as P
}
export async function wsRmAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const ws = core.findWs(String(p.id ?? ''))
  const n = (await core.wsPeek(ws.id).catch(() => ({}))) as { dirty?: number; ahead?: number; unpushed?: number; op?: string }
  if (ws.from === by && ws.id !== by && !n.dirty && !n.unpushed && !n.op) return // R1: its own worker, with nothing only there
  const lost = [n.dirty ? `${n.dirty} uncommitted file${n.dirty === 1 ? '' : 's'}` : '', n.unpushed ? `${n.unpushed} commit${n.unpushed === 1 ? '' : 's'} on no remote` : '', n.op ? `the ${n.op} paused in it` : ''].filter(Boolean).join(', ')
  await rmAsk(p, `delete the workspace ${ws.name ?? ws.id}`, `Its folder and its tabs go${ws.id === by ? ' (its own: the agent ends with it)' : ''}.${lost ? ` With it: ${lost}.` : ''}`)
}
// an agent's look at other apps' windows (laki screen windows, laki screen shot <app>: Laki's Screen Recording, past
// the agent's own prompts): the user says yes in the app first, the app named (Always: that one, from that workspace,
// until Laki restarts); none in Recording mode. A sandboxed one's is refused (boxNo); the simulator needs no ask
const windowOk = new Set<string>()
export async function windowAsk(p: Params) {
  const by = core.agentCaller(p.from)
  const app = String(p.app ?? '').trim()
  if (by && handOp(p.op)) return handAsk(p, by)
  if (!by || !(p.op === 'windows' || (p.op === 'shot' && app))) return
  if (core.state.settings?.recording) throw new Error("an agent can't see other apps' windows in Recording mode: it's the user's (ask them)")
  // the window it would take, named by its app and title (a name matches a title too: "e" is any window with an e in it);
  // the shot takes that one by its id (device.ts windowFor). Always holds for an app matched by its name, not a title
  const w = p.op === 'shot' ? await windowFor(app) : undefined
  const name = (w?.app ?? app).slice(0, 80)
  const key = `${by}>${p.op === 'windows' ? '' : name.toLowerCase()}`
  const holds = p.op === 'windows' || !!w?.named
  if (holds && windowOk.has(key)) return w?.id
  if (!core.clients.size) throw new Error("an agent sees other apps' windows once the user allows it in Laki's window, and it isn't open: ask them")
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(w => w.id === by)?.name ?? by
  const target = p.op === 'windows' ? 'list the windows on your screen' : `take a screenshot of ${name}'s window${w?.title ? ` "${w.title.slice(0, 80)}"` : ''}`
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'window', agent, from: ws, to: p.op === 'windows' ? '' : name, target, text: p.op === 'windows' ? "Each window's app and title." : `What it shows now, as a picture the agent reads.`, ws: by, tab: fromTab(p.from), ...(!holds && { once: true }) }) // once: a title's match, no Always offered
  if (how !== 'once' && how !== 'always') throw new Error(`${target}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
  if (how === 'always' && holds) windowOk.add(key)
  return w?.id
}

// C22: its click or keys in an app's window it just shot: asked with the app, the window and what goes, before anything
// is sent. Always: that app's exact name, from that workspace, until Laki restarts, apart from a picture's
async function handAsk(p: Params, by: string) {
  const w = await handWindow(p, String(fromTab(p.from) ?? ''))
  const key = `${by}>hand>${w.app.toLowerCase()}`
  if (windowOk.has(key)) return w.id
  const text = String(p.text ?? '')
  if (p.op === 'keys' && !p.key && (BLANK.test(text) || rowsOf(text) > CMD_ROWS)) throw new Error('the text is too long to show the user whole: send it in parts')
  if (!core.clients.size) throw new Error("an agent clicks or types in an app once the user allows it in Laki's window, and it isn't open: ask them")
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(x => x.id === by)?.name ?? by
  const target = `${p.op === 'click' ? 'click' : 'type'} in ${w.app}'s window${w.title ? ` "${w.title.slice(0, 80)}"` : ''}`
  const what = p.op === 'click' ? `A click at ${Math.round(Number(p.x))}, ${Math.round(Number(p.y))} of the window.` : p.key ? `It presses ${p.key}.` : `It types:\n\n${text}`
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'window', hand: true, agent, from: ws, to: w.app, target, text: what, ws: by, tab: fromTab(p.from) })
  if (how !== 'once' && how !== 'always') throw new Error(`${target}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
  if (how === 'always') windowOk.add(key)
  return w.id
}

// an agent's command in a new terminal tab (tabNew's cmd): it runs as you, past the agent's own permission prompts, so
// you allow it in the app each time (no Always); no window, no answer or a no: refused
const CMD_ASK = 2000
// and padding that would push its end out of the dialog's sight (macOS hides its scrollbar): a blank line, or more rows
// than it shows (each line's, wrapped at about 50 characters: spaces between words count)
const BLANK = /\n[ \t]*\n/
const CMD_ROWS = 20
const rowsOf = (cmd: string) => cmd.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 50)), 0)
export async function cmdAsk(from: Params, by: string, ws: string, cmd: string) {
  const name = (id: string) => core.state.workspaces.find(w => w.id === id)?.name ?? id
  const to = ws
  if (HIDDEN.test(cmd)) throw new Error("the command has characters the user couldn't see (a control, direction or zero-width one): ask them to run it, or put it in a script") // you allow what you read
  if (cmd.length > CMD_ASK) throw new Error(`the command is longer than ${CMD_ASK} characters, too long to show the user whole: ask them to run it, or put it in a script`) // you allow what you read, all of it
  if (BLANK.test(cmd) || rowsOf(cmd) > CMD_ROWS) throw new Error(`the command has blank lines, or more than the ${CMD_ROWS} rows the ask shows, too much to show the user whole: ask them to run it, or put it in a script`)
  if (!core.clients.size) throw new Error("an agent's command runs once the user allows it in Laki's window, and it isn't open: ask the user to run it")
  const agent = core.state.tabs.find(t => t.id === from?.tab)?.name ?? 'An agent'
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'cmd', agent, from: name(by), to: name(to), target: 'a command', text: cmd, ws: by, tab: from?.tab })
  if (how !== 'once') throw new Error(`${how === 'deny' ? 'the user said no to' : 'no answer from the user for'} the command: ask them to run it themselves`)
}
