// A67: a bot answers its own agent's question (laki_answer): only with its Answer its agents' questions on, only in a
// workspace it started (fromBot), only a choice question (shared/ask.ts waitKind 'ask': claude's AskUserQuestion, a
// menu with no yes and no), never a permission, a plan to approve, a secret or a form: those stay the user's. Each one
// in its Activity (kind answer: the question and the pick), whose Change puts the question back in the tab's box for you
import type { Bot } from '../shared/types.ts'
import { secretHolds, waitKind } from '../shared/ask.ts'
import { botAct } from './botActs.ts'
import { findBot } from './bots.ts'
import { answer, findWs, rtOf, sessions, state, statusOf, tabView, tracked } from './core.ts'
import { pickedFor } from './phone.ts'

export async function botAgentAnswer(o: { bot?: unknown; ws?: unknown; tab?: unknown; n?: unknown; text?: unknown }) {
  const b: Bot = typeof o.bot === 'string' && o.bot ? findBot(o.bot) : (() => { throw new Error("only in a bot's chat") })()
  if (!b.answerAgents) throw new Error(`answering its agents' questions is off for ${b.name}: the user turns it on in its Settings`)
  const w = findWs(String(o.ws ?? ''))
  if (w.fromBot?.id !== b.id) throw new Error(`${w.name ?? w.id} isn't a workspace ${b.name} started: its questions are the user's`)
  const tabs = state.tabs.filter(t => t.workspace === w.id && tracked(t) && (o.tab === undefined || t.id === o.tab || t.name === o.tab))
  const t = tabs.find(x => statusOf(x) === 'waiting')
  if (!t) throw new Error(`no agent in ${w.name ?? w.id} is asking anything now`)
  await sessions.get(t.id)?.flushed() // its menu as drawn: the hook that says it asks can come before it
  const v = tabView(t, 'waiting')
  const perm = rtOf(t.id).perm
  if ((perm && perm.tool !== 'AskUserQuestion') || waitKind(v) !== 'ask' || v.ask?.tool === 'ExitPlanMode' || v.planAsk || secretHolds(v) || v.elicit || !v.ask?.options.length) throw new Error(`${t.name} asks for a permission (or a plan, a secret, a form): that's the user's alone`)
  const words = typeof o.text === 'string' ? o.text.trim().toLowerCase() : ''
  const opt = typeof o.n === 'number' ? v.ask.options.find(x => x.n === o.n) : words ? (v.ask.options.find(x => x.label.toLowerCase() === words) ?? v.ask.options.find(x => x.label.toLowerCase().startsWith(words))) : undefined
  if (!opt) throw new Error(`n or text: one of its choices (${v.ask.options.map(x => `${x.n}. ${x.label}`).join('; ')})`)
  const r = await answer({ tab: t.id, n: opt.n, label: opt.label })
  pickedFor(t.id, `${b.name} picked ${r.picked}. Change it in the tab on your Mac`) // M21: its push (Telegram, Slack) says who answered, not "Answered on the Mac"; none pushed: nothing
  botAct(b.id, { kind: 'answer', ws: w.id, tab: t.id, q: (v.ask.question ?? '').slice(0, 300), label: `${t.name}: ${r.picked}`, origin: 'on its own' })
  return { picked: r.picked, tab: t.id }
}
