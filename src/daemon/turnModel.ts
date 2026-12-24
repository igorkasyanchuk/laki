// U66: the next message on an agent tab with another model or effort, without a new workspace or a profile written.
// A running claude takes its own /model and /effort (C27) commands, typed before the message once its screen says each
// is set (the window's model chip, Slack's and Telegram's !model, !effort); "this turn only" types the ones before back
// as that turn ends. keep writes model and effort on the tab, so a restart starts with them (agentCmd.ts' flags). An
// agent with no such command (codex, a claude too old for /effort) takes them from its next restart only: keep, or it's
// refused. Claude itself saves what either command sets as its default for new sessions, in the account's settings.json
// (tried on 2.1.357: model; modelSettings[<model id>].effortLevel, read before the older effortLevel; max is the
// session's only, /effort auto and /model default clear theirs): put back, that's the one before. So what to put back is
// on the tab (Tab.turnOnly, R144: a restart keeps it), with the defaults as they were; and a tab with a model or effort of
// its own that isn't the default is started again with this turn's as flags, then with its own: flags save nothing. Laki
// only reads that file
// ponytail: claude's own only; codex's /model is a picker
import { join } from 'node:path'
import { readJson } from '../shared/conn.ts'
import { EFFORTS, MODELS, type Agent, type Tab, type TurnOnly } from '../shared/types.ts'
import { accountNamed, homeDir } from './accounts.ts'
import { alertShow } from './alerts.ts'
import { changed, halfTyped, presetOf, resolveTarget, rtOf, save, sessions, state, tracked, typeInto, wsLog } from './core.ts'
import { statusOf } from './meters.ts'
import { asleep, behind, sleepNow, wake } from './resources.ts'

const MODEL_ID = /^[\w.:/@[\]-]{1,80}$/
const SET = { model: /Set model to|model set to/i, effort: /Set effort level to|Effort level set to/i } // claude's confirms
type Kind = keyof typeof SET
export const WAIT_MS = Number(process.env.LAKI_MODEL_WAIT_MS) || 6000
const held = new Map<string, Tab>() // tabs with something to put back (turnBackTick)
const sending = new Set<string>() // tabs whose message isn't typed yet: nothing is put back meanwhile

// what claude starts a new session with there: the account's settings.json, read only. efforts: by model id, '' for the
// older one of every model. An SSH host's isn't read: none
function savedOf(tab: Tab): TurnOnly['def'] {
  if (state.workspaces.find(w => w.id === tab.workspace)?.host) return { efforts: {} }
  const j = readJson<{ model?: unknown; effortLevel?: unknown; modelSettings?: Record<string, { effortLevel?: unknown } | null> }>(join(accountNamed(tab.account)?.dir ?? homeDir('claude'), 'settings.json'))
  const efforts = Object.fromEntries([['', j?.effortLevel] as [string, unknown], ...Object.entries(j?.modelSettings ?? {}).map(([k, v]) => [k, v?.effortLevel] as [string, unknown])].filter((x): x is [string, string] => typeof x[1] === 'string'))
  return { ...(typeof j?.model === 'string' && { model: j.model }), efforts }
}
const effortIn = (tab: Tab, def: TurnOnly['def']) => def.efforts[statusOf(tab)?.model?.replace(/\[1m\]$/i, '') ?? ''] ?? def.efforts['']

// a model or effort for this agent, or why not (the words go to Slack, Telegram, the window as they are)
export function turnPick(preset: string | undefined, o: { model?: unknown; effort?: unknown }) {
  const model = typeof o.model === 'string' && o.model.trim() ? o.model.trim() : undefined
  const effort = typeof o.effort === 'string' && o.effort.trim() ? o.effort.trim().toLowerCase() : undefined
  if (model && !MODEL_ID.test(model)) throw new Error(`no model ${model.slice(0, 40)}: a model's name or id`)
  if (model && preset === 'claude' && !MODELS.claude!.includes(model) && !/^claude-/.test(model) && model !== 'default') throw new Error(`no model ${model} for claude: ${MODELS.claude!.join(', ')} or a claude-… id`)
  const efforts = EFFORTS[preset as Agent]
  if (effort && !efforts?.includes(effort)) throw new Error(efforts ? `no effort ${effort}: ${efforts.join(', ')}` : `${preset ?? 'this agent'} takes no effort`)
  return { model, effort }
}

export async function sendWith<R extends object>(p: { target: string; model?: unknown; effort?: unknown; keep?: unknown }, go: () => R | Promise<R>): Promise<R & { model?: string; effort?: string }> {
  const tab = resolveTarget(p.target)
  if (!tracked(tab)) throw new Error(`${tab.name} isn't an agent: a model is an agent's`)
  const { model, effort } = turnPick(tab.preset, p)
  const keep = p.keep === true
  const claude = tab.preset === 'claude'
  if (!keep && !claude) throw new Error(later(tab, model ? 'that model' : 'an effort'))
  const was = effort && !keep ? effortNow(tab) : undefined
  if (effort && !keep && !was) throw new Error(later(tab, 'an effort')) // nothing to put back: not known yet
  if (keep) {
    if (model) tab.model = model === 'default' ? undefined : model
    if (effort) tab.effort = effort
    save(), changed()
  }
  const own = { model: tab.model || presetOf(tab)?.model?.trim() || undefined, effort: tab.effort || presetOf(tab)?.effort?.trim() || undefined }
  const def = tab.turnOnly?.def ?? (keep ? { efforts: {} } : savedOf(tab)) // one not put back yet: as it was before that one
  // its own isn't the default: typed back, it would be (R144)
  const flags = !keep && !state.workspaces.find(w => w.id === tab.workspace)?.host && ((!!model && !!own.model && own.model !== def.model) || (!!effort && !!own.effort && own.effort !== effortIn(tab, def)))
  let now = false // the effort, taken as it runs
  let r: R
  sending.add(tab.id), held.set(tab.id, tab)
  try {
    if (flags) {
      ready(tab, model ? 'model' : 'effort')
      const busy = (await behind([tab]))(tab)
      if (busy) throw new Error(`${tab.name}'s ${model ? 'model' : 'effort'} for one turn needs a restart, and ${busy}: once that ends, or keep it`)
      ready(tab, model ? 'model' : 'effort')
      sleepNow(tab.id) // what's sent next wakes it, with these (agentCmd.ts), and waits until it's up
      tab.turnOnly = { ...tab.turnOnly /* typed before and not back yet: that too */, def, flags: { ...tab.turnOnly?.flags, ...(model && { model }), ...(effort && { effort }) } }
      now = true
      save()
    } else {
      if (claude && model) await liveSet(tab, 'model', model, def, keep ? undefined : (own.model ?? def.model ?? 'default'))
      if (claude && effort)
        now = await liveSet(tab, 'effort', effort, def, was).then(
          () => true,
          e => { if (!keep) throw e; return false }, // kept: its next restart has it
        )
    }
    r = await go()
  } catch (e) {
    unflag(tab)
    turnBack(tab) // nothing went: this turn's typed back now, not left on till some later turn ends
    throw e
  } finally {
    sending.delete(tab.id)
  }
  return { ...r, ...(model && { model: claude ? 'now' : 'next restart' }), ...(effort && { effort: now ? 'now' : 'next restart' }) }
}
const later = (tab: Tab, what: string) => `${tab.name} takes ${what} from its next restart only: keep it`
// the effort it runs with: its status line's, else the one it was started with
const effortNow = (tab: Tab) => statusOf(tab)?.effort ?? (tab.effort || presetOf(tab)?.effort?.trim() || undefined)

// one of claude's own commands typed into it, idle, and its screen's word that it's set; was: what to put back after
function ready(tab: Tab, kind: Kind) {
  const s = sessions.get(tab.id)
  if (!s || s.exited) throw new Error(`${tab.name} isn't running`)
  if (rtOf(tab.id).status !== 'idle') throw new Error(`${tab.name} is ${rtOf(tab.id).status === 'waiting' ? 'asking you something' : 'working'}: change its ${kind} when it's idle`)
}
async function liveSet(tab: Tab, kind: Kind, to: string, def: TurnOnly['def'], was?: string) {
  ready(tab, kind)
  if (!(await typed(tab, kind, to))) throw new Error(kind === 'effort' ? later(tab, 'an effort') : `${tab.name} didn't say its model was set: nothing sent`)
  if (was) tab.turnOnly = { [kind]: was, ...tab.turnOnly, def } // the first one before stays
  else if (tab.turnOnly) (delete tab.turnOnly[kind], delete tab.turnOnly.flags?.[kind]), tidy(tab) // kept: nothing to put back
  save()
}
// asleep with nothing on its way to it: it starts with its own flags, and only what was typed is left to put back
function unflag(tab: Tab) {
  if (tab.turnOnly?.flags && asleep.has(tab.id) && !tab.queue?.length) delete tab.turnOnly.flags, tidy(tab), save()
}
// nothing left to put back: gone from the tab
function tidy(tab: Tab) {
  const b = tab.turnOnly
  if (b && !b.model && !b.effort && !b.flags?.model && !b.flags?.effort) delete tab.turnOnly
}
async function typed(tab: Tab, kind: Kind, to: string) {
  const s = sessions.get(tab.id)!
  // its confirm, a new one: a Set model line already on screen (an earlier /model) says nothing about this one
  const sets = () => s.screenText(40).split('\n').slice(-12).filter(l => SET[kind].test(l))
  const was = sets()
  typeInto(s, `/${kind} ${to}`)
  for (let t = 0; t < WAIT_MS && !s.exited; t += 100) {
    await new Promise(ok => setTimeout(ok, 100))
    const now = sets()
    if (now.length > was.length || (now.length > 0 && now.at(-1) !== was.at(-1))) return true
  }
  return false
}
// this turn only: the model and effort before, typed again as the turn ends, one after the other (main.ts adds it to
// core's turnEnds). One at work again by then (a queued message) gets them as that turn ends
const going = new Set<string>()
export function turnBack(tab: Tab) {
  if (!tab.turnOnly || going.has(tab.id)) return
  going.add(tab.id)
  setTimeout(() => void putBack(tab).catch(e => wsLog({ id: tab.workspace }, `${tab.name}: its model or effort isn't back: ${(e as Error).message}`)).finally(() => going.delete(tab.id)), 300)
}
async function putBack(tab: Tab) {
  const b = tab.turnOnly
  const free = () => tab.turnOnly === b && !sending.has(tab.id) && state.tabs.includes(tab) && !!sessions.get(tab.id) && !sessions.get(tab.id)!.exited && rtOf(tab.id).status === 'idle'
  if (!b || !free() || halfTyped(tab.id)) return // a line you're typing there: it would be lost, or go with the command
  if (b.flags) {
    // later (turnBackTick): what's queued goes to it, a usage limit's turn goes on after it, what runs would end with it
    if (tab.queue?.length || rtOf(tab.id).limit || (await behind([tab]))(tab) || !free() || halfTyped(tab.id)) return
    delete b.flags
    tidy(tab), save()
    sleepNow(tab.id), wake(tab.id) // its own flags again; what's sent meanwhile waits
    return
  }
  // the effort first: it was set for this turn's model. max is the session's only: the default before it, then max
  const effort = b.effort && (b.effort === 'max' ? [effortIn(tab, b.def) ?? 'auto', 'max'] : [(b.model && effortIn(tab, b.def)) || b.effort])
  for (const [kind, tos] of [['effort', effort], ['model', b.model && [b.model]]] as const) {
    for (const to of tos || []) {
      if (!free()) return
      if (!(await typed(tab, kind, to)) && !sessions.get(tab.id)?.exited) wsLog({ id: tab.workspace }, `${tab.name} didn't say its ${kind} is back to ${to}`)
    }
    if (tab.turnOnly !== b || !sessions.get(tab.id) || sessions.get(tab.id)!.exited) return // gone in the middle: turnBackTick says it
    delete b[kind]
    tidy(tab), save()
  }
}
// R144: one its turn's end missed: a daemon restarted in the middle, a tab asleep then, or gone before it (closed, its
// agent ended): then what its commands left as claude's default is said once, Laki never writes it
export function turnBackTick() {
  for (const t of state.tabs) if (t.turnOnly) held.set(t.id, t)
  for (const [id, t] of held) {
    if (sending.has(id)) continue // its commands are being typed: what to put back comes with them
    const s = sessions.get(id)
    unflag(t)
    if (t.turnOnly && state.tabs.includes(t) && (asleep.has(id) || (s && !s.exited))) {
      if (!asleep.has(id) && !t.queue?.length && rtOf(id).status === 'idle') turnBack(t)
      continue
    }
    held.delete(id)
    if (t.turnOnly) leftSaid(t, t.turnOnly)
  }
}
function leftSaid(t: Tab, { def, model, effort }: TurnOnly) {
  delete t.turnOnly
  save()
  if (!model && !effort) return // flags alone saved nothing
  const now = savedOf(t)
  const cmds = [
    ...(now.model !== def.model ? [`/model ${def.model ?? 'default'}`] : []),
    ...[...new Set([...Object.keys(now.efforts), ...Object.keys(def.efforts)])].filter(k => now.efforts[k] !== def.efforts[k]).map(k => `/effort ${def.efforts[k] ?? 'auto'}${k && ` (on ${k})`}`),
  ]
  if (cmds.length) void alertShow({ title: "Claude Code's default changed", text: `A tab ended before its turn did, so what was picked for that turn is Claude Code's default for new sessions now. To put it back, type in a Claude Code chat: ${cmds.join(', then ')}` }, 'notice', 'Laki')
}
// before the tabs start again (main.ts, ahead of restoreAll): one whose terminal went with the daemon starts with its own
export const turnBackStart = () => state.tabs.forEach(t => t.turnOnly?.flags && !sessions.has(t.id) && (delete t.turnOnly.flags, tidy(t)))
// Slack's and Telegram's: a message's leading !model <name> and !effort <level> taken off it, for send's model and effort
// (this turn only); the rest goes on as the message. The names are checked by send (turnPick): an unknown one is said back
export function turnPrefix(text: string): { text: string; model?: string; effort?: string } {
  const o: { model?: string; effort?: string } = {}
  let t = text.trimStart()
  for (let m = /^!(model|effort)\s+(\S+)\s*/i.exec(t); m; m = /^!(model|effort)\s+(\S+)\s*/i.exec(t)) (o[m[1].toLowerCase() as 'model' | 'effort'] = m[2]), (t = t.slice(m[0].length))
  return { text: t, ...o }
}
