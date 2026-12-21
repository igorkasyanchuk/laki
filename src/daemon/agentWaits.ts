// A83: what agents and bots start run on their own, and the user is told on screen when one really waits for them.
// agentPerm: a codex tab a bot or an agent starts naming no mode runs in Settings › Agents & profiles' codexAgentPerm
// (unset: Auto mode), its Accept edits only where it stays in codex's sandbox (codexBoxed), else Auto; a tab you start
// keeps its profile's. waitCards: a bot's, a helper's or a batch step's agent that waits on what its bot may not answer
// (a permission, a plan, a secret, a form), or longer than waitCardAfter minutes (unset: 2): one card on screen (alerts.ts
// alertShow, Laki's own) naming the workspace, the agent and what it asks, with Open tab, and Allow and Deny for a short
// permission ask read whole; once per wait, none under Do not disturb, a muted or hidden workspace (Recording mode);
// closed as the tab stops waiting
import { codexBoxed, type Tab, type View } from '../shared/types.ts'
import { waitKind } from '../shared/ask.ts'
import { alertClose, alertShow } from './alerts.ts'
import { answer, broadcast, clients, log, presetNamed, sessions, state, tabStatus, turnWaits, view } from './core.ts'
import { ownArgs } from './loginShell.ts'
import { dndOn } from './queue.ts'
import { hidden, mutedWs } from './phone.ts'

export function agentPerm(p: { preset?: unknown; perm?: unknown; sandbox?: unknown }): string | undefined {
  if (p.perm !== undefined) return undefined
  const name = typeof p.preset === 'string' && p.preset ? p.preset : state.settings?.agent || 'claude'
  const pr = presetNamed(name)
  const agent = pr?.agent ?? name
  if (agent !== 'codex') return undefined
  const want = state.settings?.codexAgentPerm ?? 'auto'
  return want === 'acceptEdits' && !codexBoxed(agent, want, ownArgs(agent, pr?.args), p.sandbox === false || pr?.sandbox === false) ? 'auto' : want
}

const cards = new Map<string, { id?: string; timer?: NodeJS.Timeout; watch?: NodeJS.Timeout }>() // a waiting tab's
const whose = (t: Tab) => !!t.byBot || !!t.helper || !!t.parentTab || !!state.workspaces.find(w => w.id === t.workspace)?.fromBot
const ALLOW_MAX = 200
function show(t: Tab, question: string) {
  const c = cards.get(t.id)
  if (!c || c.id || tabStatus(t.id) !== 'waiting' || !clients.size) return
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (dndOn() || mutedWs(ws) || hidden(ws)) return
  const ask = (view() as View).tabs.find(x => x.id === t.id)?.ask ?? sessions.get(t.id)?.ask() // the hook's ask with its menu, as the window shows it
  const short = !!ask?.tool && !!ask.what && !ask.what.endsWith('…') && ask.what.length <= ALLOW_MAX && (ask.options?.length ?? 0) !== 1 // Allow and Deny: its first and last
  const text = `${t.name} in ${ws?.name ?? t.workspace} waits for you: ${(ask?.what ? `${ask.tool ?? ''} ${ask.what}` : question).trim().slice(0, 400)}`
  try {
    const r = alertShow({ text, title: 'An agent waits for you', choices: ['Open tab', ...(short ? ['Allow', 'Deny'] : [])], from: { tab: t.id, ws: t.workspace } }, 'alert', 'Laki')
    if (!(r instanceof Promise)) return
    void r.then(a => {
      cards.delete(t.id)
      if (a.choice === 'Open tab') broadcast({ ev: 'focus', tab: t.id })
      else if ((a.choice === 'Allow' || a.choice === 'Deny') && tabStatus(t.id) === 'waiting') void answer({ tab: t.id, pick: a.choice === 'Allow' ? 'first' : 'last' }).catch(e => log(`wait card ${t.id}: ${(e as Error).message}`))
    })
    c.id = r.id ?? undefined
  } catch (e) {
    log(`wait card ${t.id}: ${(e as Error).message}`)
  }
}
export function waitCardsWire() {
  turnWaits.add((t, o) => {
    if (!whose(t) || cards.has(t.id)) return
    const tv = (view() as View).tabs.find(x => x.id === t.id)
    const kind = waitKind({ ask: tv?.ask, planAsk: tv?.planAsk, secret: tv?.secret, elicit: tv?.elicit }, o.question)
    const mayNot = kind === 'perm' || !!tv?.planAsk || !!tv?.secret || !!tv?.elicit || tv?.ask?.tool === 'ExitPlanMode'
    const c: { id?: string; timer?: NodeJS.Timeout; watch?: NodeJS.Timeout } = {}
    cards.set(t.id, c)
    if (mayNot) show(t, o.question)
    else c.timer = setTimeout(() => show(t, o.question), (state.settings?.waitCardAfter ?? 2) * 60e3)
    // its wait over (answered here, in the tab, by its bot): the card goes, the next wait gets its own
    c.watch = setInterval(() => {
      if (tabStatus(t.id) === 'waiting' && state.tabs.some(x => x.id === t.id)) return
      clearInterval(c.watch)
      clearTimeout(c.timer)
      if (c.id) alertClose(c.id)
      if (cards.get(t.id) === c) cards.delete(t.id)
    }, 1000)
  })
}
