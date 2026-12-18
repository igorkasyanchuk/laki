// U66: the next message on an agent tab with another model or effort, without a new workspace or a profile written.
// A running claude takes its own /model command, typed before the message once its screen says the model is set (the
// window's model chip, Slack's and Telegram's !model); "this turn only" types the one before back as that turn ends.
// keep writes model and effort on the tab, so a restart starts with them (agentCmd.ts' flags). An agent with no such
// command (codex, and every effort) takes them from its next restart only: keep, or it's refused.
// ponytail: claude's /model only; codex's /model is a picker, and an effort has no command to type
import { EFFORTS, MODELS, type Agent, type Tab } from '../shared/types.ts'
import { changed, presetOf, resolveTarget, rtOf, save, sessions, tracked, typeInto } from './core.ts'

const MODEL_ID = /^[\w.:/@[\]-]{1,80}$/
const SET = /Set model to|model set to/i // claude's confirm
export const WAIT_MS = Number(process.env.LAKI_MODEL_WAIT_MS) || 6000
const back = new Map<string, string>() // a tab's model to type again as its turn ends (this turn only)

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
  const live = !!model && tab.preset === 'claude'
  if (!keep && (!live || effort)) throw new Error(`${tab.name} takes ${model && !live ? 'that model' : 'an effort'} from its next restart only: keep it`)
  if (keep) {
    if (model) tab.model = model === 'default' ? undefined : model
    if (effort) tab.effort = effort
    save(), changed()
  }
  if (live) await liveModel(tab, model!, keep)
  let r: R
  try {
    r = await go()
  } catch (e) {
    modelBack(tab) // nothing went: this turn's model typed back now, not left on till some later turn ends
    throw e
  }
  return { ...r, ...(model && { model: live ? 'now' : 'next restart' }), ...(effort && { effort: 'next restart' }) }
}

async function liveModel(tab: Tab, model: string, keep: boolean) {
  const s = sessions.get(tab.id)
  if (!s || s.exited) throw new Error(`${tab.name} isn't running`)
  if (rtOf(tab.id).status !== 'idle') throw new Error(`${tab.name} is ${rtOf(tab.id).status === 'waiting' ? 'asking you something' : 'working'}: change its model when it's idle`)
  // its confirm, a new one: a Set model line already on screen (an earlier /model) says nothing about this one
  const sets = () => s.screenText(40).split('\n').slice(-12).filter(l => SET.test(l))
  const was = sets()
  typeInto(s, `/model ${model}`)
  for (let t = 0; t < WAIT_MS; t += 100) {
    await new Promise(ok => setTimeout(ok, 100))
    const now = sets()
    if (now.length > was.length || (now.length > 0 && now.at(-1) !== was.at(-1))) {
      if (!keep && !back.has(tab.id)) back.set(tab.id, tab.model || presetOf(tab)?.model?.trim() || 'default')
      return
    }
  }
  throw new Error(`${tab.name} didn't say its model was set: nothing sent`)
}
// this turn only: the model before, typed again as the turn ends (main.ts adds it to core's turnEnds)
export function modelBack(tab: Tab) {
  const m = back.get(tab.id)
  if (!m) return
  back.delete(tab.id)
  const s = sessions.get(tab.id)
  if (s && !s.exited) setTimeout(() => !s.exited && rtOf(tab.id).status === 'idle' && typeInto(s, `/model ${m}`), 300)
}
// Slack's and Telegram's: a message's leading !model <name> and !effort <level> taken off it, for send's model and effort
// (this turn only); the rest goes on as the message. The names are checked by send (turnPick): an unknown one is said back
export function turnPrefix(text: string): { text: string; model?: string; effort?: string } {
  const o: { model?: string; effort?: string } = {}
  let t = text.trimStart()
  for (let m = /^!(model|effort)\s+(\S+)\s*/i.exec(t); m; m = /^!(model|effort)\s+(\S+)\s*/i.exec(t)) (o[m[1].toLowerCase() as 'model' | 'effort'] = m[2]), (t = t.slice(m[0].length))
  return { text: t, ...o }
}
