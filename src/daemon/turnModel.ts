// U66: the next message on an agent tab with another model or effort, without a new workspace or a profile written.
// A running claude takes its own /model and /effort (C27) commands, typed before the message once its screen says each
// is set (the window's model chip, Slack's and Telegram's !model, !effort); "this turn only" types the ones before back
// as that turn ends. keep writes model and effort on the tab, so a restart starts with them (agentCmd.ts' flags). An
// agent with no such command (codex, a claude too old for /effort) takes them from its next restart only: keep, or it's
// refused. Claude itself saves what either command sets as its default for new sessions (tried on 2.1.356; max is the
// session's only): put back, that's the one before
// ponytail: claude's own only; codex's /model is a picker
import { EFFORTS, MODELS, type Agent, type Tab } from '../shared/types.ts'
import { changed, presetOf, resolveTarget, rtOf, save, sessions, tracked, typeInto, wsLog } from './core.ts'
import { statusOf } from './meters.ts'

const MODEL_ID = /^[\w.:/@[\]-]{1,80}$/
const SET = { model: /Set model to|model set to/i, effort: /Set effort level to|Effort level set to/i } // claude's confirms
type Kind = keyof typeof SET
export const WAIT_MS = Number(process.env.LAKI_MODEL_WAIT_MS) || 6000
const back = new Map<string, { model?: string; effort?: string }>() // a tab's, to type again as its turn ends (this turn only)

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
  let now = false // the effort, taken as it runs
  let r: R
  try {
    if (claude && model) await liveSet(tab, 'model', model, keep ? undefined : tab.model || presetOf(tab)?.model?.trim() || 'default')
    if (claude && effort)
      now = await liveSet(tab, 'effort', effort, was).then(
        () => true,
        e => { if (!keep) throw e; return false }, // kept: its next restart has it
      )
    r = await go()
  } catch (e) {
    turnBack(tab) // nothing went: this turn's typed back now, not left on till some later turn ends
    throw e
  }
  return { ...r, ...(model && { model: claude ? 'now' : 'next restart' }), ...(effort && { effort: now ? 'now' : 'next restart' }) }
}
const later = (tab: Tab, what: string) => `${tab.name} takes ${what} from its next restart only: keep it`
// the effort it runs with: its status line's, else the one it was started with
const effortNow = (tab: Tab) => statusOf(tab)?.effort ?? (tab.effort || presetOf(tab)?.effort?.trim() || undefined)

// one of claude's own commands typed into it, idle, and its screen's word that it's set; was: what to put back after
async function liveSet(tab: Tab, kind: Kind, to: string, was?: string) {
  const s = sessions.get(tab.id)
  if (!s || s.exited) throw new Error(`${tab.name} isn't running`)
  if (rtOf(tab.id).status !== 'idle') throw new Error(`${tab.name} is ${rtOf(tab.id).status === 'waiting' ? 'asking you something' : 'working'}: change its ${kind} when it's idle`)
  if (!(await typed(tab, kind, to))) throw new Error(kind === 'effort' ? later(tab, 'an effort') : `${tab.name} didn't say its model was set: nothing sent`)
  if (was) back.set(tab.id, { [kind]: was, ...back.get(tab.id) }) // the first one before stays
  else delete back.get(tab.id)?.[kind] // kept: nothing to put back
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
export function turnBack(tab: Tab) {
  const b = back.get(tab.id)
  if (!b) return
  setTimeout(async () => {
    for (const kind of ['model', 'effort'] as const) {
      const s = sessions.get(tab.id)
      if (!s || s.exited) return void back.delete(tab.id)
      if (rtOf(tab.id).status !== 'idle' || back.get(tab.id) !== b) return
      const to = b[kind]
      if (!to) continue
      delete b[kind]
      if (!(await typed(tab, kind, to))) wsLog({ id: tab.workspace }, `${tab.name} didn't say its ${kind} is back to ${to}`)
    }
    if (back.get(tab.id) === b) back.delete(tab.id)
  }, 300)
}
// Slack's and Telegram's: a message's leading !model <name> and !effort <level> taken off it, for send's model and effort
// (this turn only); the rest goes on as the message. The names are checked by send (turnPick): an unknown one is said back
export function turnPrefix(text: string): { text: string; model?: string; effort?: string } {
  const o: { model?: string; effort?: string } = {}
  let t = text.trimStart()
  for (let m = /^!(model|effort)\s+(\S+)\s*/i.exec(t); m; m = /^!(model|effort)\s+(\S+)\s*/i.exec(t)) (o[m[1].toLowerCase() as 'model' | 'effort'] = m[2]), (t = t.slice(m[0].length))
  return { text: t, ...o }
}
