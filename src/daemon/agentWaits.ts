// A83: what agents and bots start run on their own, and the user is told on screen when one really waits for them.
// agentPerm: a codex tab a bot or an agent starts naming no mode runs in Settings › Agents & profiles' codexAgentPerm
// (unset: Auto mode), its Accept edits only where it stays in codex's sandbox (codexBoxed), else Auto; a tab you start
// keeps its profile's. waitCards: a bot's, a helper's or a batch step's agent that waits on what its bot may not answer
// (a permission, a plan, a secret, a form), or longer than waitCardAfter minutes (unset: 2): one card on screen (alerts.ts
// alertShow, Laki's own) naming the workspace, the agent and what it asks, with Open tab, and Allow and Deny for a short
// permission ask read whole; once per wait, none under Do not disturb, a muted or hidden workspace (Recording mode);
// closed as the tab stops waiting
import { type Agent, codexBoxed, isAgent, PERM_RANK, PERM_WORDS, permRank, PERMS, type RunAction, type Sep, type Tab, type TabView, withinCeiling } from '../shared/types.ts'
import { OPEN_TAB, secretHolds, waitKind } from '../shared/ask.ts'
import { alertClose, alertShow } from './alerts.ts'
import { answer, broadcast, changed, clients, leadMode, log, presetNamed, save, sessions, startsAskless, state, statusOf, tabStatus, tabView, turnWaits } from './core.ts'
import { ownArgs } from './loginShell.ts'
import { dndOn } from './queue.ts'
import { hidden, ownMute } from './phone.ts'

export function agentPerm(p: { preset?: unknown; perm?: unknown; sandbox?: unknown }, bot?: string, lead?: string): string | undefined {
  if (p.perm !== undefined) return undefined
  const name = typeof p.preset === 'string' && p.preset ? p.preset : state.settings?.agent || 'claude'
  const pr = presetNamed(name)
  const agent = pr?.agent ?? name
  const b = bot ? state.bots?.find(x => x.id === bot) : undefined // A85: a bot's own mode, the window's, under the ceiling (lowered where it was above)
  if (b?.perm) return (m => (m && PERMS[agent as Agent]?.some(x => x[0] === m) ? m : undefined))((b.perm = permClamp(b.perm, `bot ${b.name}`))) // only for an agent with that mode (others: their own)
  if (agent !== 'codex') return undefined
  if (!bot && leadMode(lead, 'codex', name, p.sandbox === false ? false : undefined)) return undefined // #6: its lead's mode first (core.ts wsNew), Settings' codex mode when it has none to pass on
  const max = state.settings?.agentPermMax
  let want: string = state.settings?.codexAgentPerm ?? 'auto'
  if (!withinCeiling(want, max)) want = max && max !== 'ask' && max !== 'bypassPermissions' ? max : 'plan' // A85: never above the ceiling
  return want === 'acceptEdits' && !codexBoxed(agent, want, ownArgs(agent, pr?.args), p.sandbox === false || pr?.sandbox === false) ? (withinCeiling('auto', max) ? 'auto' : 'plan') : want
}
// A85: a stored mode (a bot's, a scheduled task's, an action's) above the ceiling the user lowered since: the ceiling's
// own at this run (said in the log); none set: as it is
export function permClamp(perm: string | undefined, what: string): string | undefined {
  const max = state.settings?.agentPermMax
  if (!perm || withinCeiling(perm, max)) return perm
  const to = max === 'ask' ? undefined : max
  log(`${what}: its mode ${perm} is above the permission ceiling (${max}): ${to ?? 'its agent asks'} this run`)
  return to
}
// S77: the mode a scheduled run starts in: its task's, else its profile's, held to the ceiling, always said when either is
// above it ('': the agent's own asking), so a profile's mode is never inherited past it; undefined: the profile's, as it is.
// No ceiling: the task's as it is. A profile's flags win over any mode: startsAskless is asked with this one after
export function runPerm(preset: string, perm: string | undefined, what?: string): string | undefined {
  const max = state.settings?.agentPermMax
  const pr = presetNamed(preset)
  if (withinCeiling(perm ?? pr?.perm, max)) return perm
  const to = max && PERMS[(pr?.agent ?? preset) as Agent]?.some(x => x[0] === max) ? max : ''
  if (what) log(`${what}: its mode ${perm ?? pr?.perm ?? 'ask'} is above the permission ceiling (${max}): ${to || 'its agent asks'} this run`)
  return to
}
// A85: the ceiling, the window's alone (main.ts refuses any other caller): Bypass permissions typed (BYPASS); null clears
export function permCeiling(p: { max?: unknown; confirm?: unknown }) {
  const max = p.max === null || p.max === undefined || p.max === '' ? undefined : String(p.max)
  if (max !== undefined && !(PERM_RANK as readonly string[]).includes(max)) throw new Error(`a ceiling: ${PERM_RANK.join(', ')}`)
  if (max === 'bypassPermissions' && p.confirm !== 'BYPASS') throw new Error('Bypass permissions: type BYPASS to allow it (what bots and agents start would never ask)')
  state.settings = { ...state.settings, agentPermMax: max as (typeof PERM_RANK)[number] | undefined }
  if (!max) delete state.settings.agentPermMax
  log(`permission ceiling: ${max ? PERM_WORDS[max as (typeof PERM_RANK)[number]] : 'none (no mode that never asks)'}`)
  save()
  changed()
  return { max: max ?? null }
}
// A85: a call that would set the ceiling or a stored mode (sent back unchanged: fine, as Settings saves them all)
const actionPerms = (l: unknown) => JSON.stringify((Array.isArray(l) ? l : []).filter((a: RunAction) => a?.perm).map((a: RunAction) => [a.name, a.perm])) // the ones with a mode: other changes are the gates' as before
export function permWrites(method: string, p: Record<string, unknown>): boolean {
  if (method === 'permCeiling') return true
  if (method === 'settingsSet') return ('agentPermMax' in p && p.agentPermMax !== state.settings?.agentPermMax) || ('actions' in p && actionPerms(p.actions) !== actionPerms(state.settings?.actions))
  if (method === 'scheduleSet') return 'perm' in p && (p.perm ?? undefined) !== (typeof p.id === 'string' ? state.schedules?.find(s => s.id === p.id)?.perm : undefined)
  if (method === 'botSet') return 'perm' in p && (p.perm ?? undefined) !== state.bots?.find(b => b.id === p.id)?.perm
  // S81: a project's MCP rules, and a group's mode (one kept or cleared by its removal is fine: a phone may move groups)
  if (method === 'projectSet' && p.mcpRules !== undefined) return true
  if (method === 'projectSet' && Array.isArray(p.seps) && (was => (p.seps as (Partial<Sep> | null)[]).some(s => (s?.perm ?? undefined) !== was?.find(x => x.id === s?.id)?.perm))(state.projects.find(x => x.id === p.id)?.seps)) return true
  if (method === 'projectSet' && p.config && typeof p.config === 'object' && 'actions' in p.config) return actionPerms((p.config as { actions?: unknown }).actions) !== actionPerms(state.projects.find(x => x.id === p.id)?.config?.actions)
  return false
}
export const permWord = (p?: string) => PERM_WORDS[PERM_RANK[permRank(p)]]
// A85: a bot's own wsNew or tabNew (main.ts' call) of an agent in a mode above the ceiling, or one that never asks, as
// an agent's are refused (rpcGates agentNo): its perm, else its profile's. A shell or a command: none of this
export function botAskless(p: { preset?: unknown; perm?: unknown; sandbox?: unknown }) {
  const name = typeof p.preset === 'string' && p.preset ? p.preset : state.settings?.agent || 'claude'
  if (!isAgent(presetNamed(name)?.agent ?? name)) return false
  return startsAskless({ preset: name, perm: typeof p.perm === 'string' ? p.perm : undefined, sandbox: p.sandbox === false ? false : undefined })
}

const cards = new Map<string, { id?: string; timer?: NodeJS.Timeout; watch?: NodeJS.Timeout }>() // a waiting tab's
const whose = (t: Tab) => !!t.byBot || !!t.helper || !!t.parentTab || !!state.workspaces.find(w => w.id === t.workspace)?.fromBot
const ALLOW_MAX = 200
function show(t: Tab, question: string) {
  const c = cards.get(t.id)
  if (!c || c.id || tabStatus(t.id) !== 'waiting' || !clients.size) return
  const ws = state.workspaces.find(w => w.id === t.workspace)
  if (dndOn() || ownMute(ws) || hidden(ws)) return // a bot's mute aside: it had its chance (waitCardAfter), or can't answer this one
  const ask = tabView(t, statusOf(t)).ask ?? sessions.get(t.id)?.ask() // the hook's ask with its menu, as the window shows it
  const short = !!ask?.tool && !!ask.what && !ask.what.endsWith('…') && ask.what.length <= ALLOW_MAX && (ask.options?.length ?? 0) !== 1 // Allow and Deny: its first and last
  const text = `${t.name} in ${ws?.name ?? t.workspace} waits for you: ${(ask?.what ? `${ask.tool ?? ''} ${ask.what}` : question).trim().slice(0, 400)}`
  try {
    const r = alertShow({ text, title: 'An agent waits for you', choices: [OPEN_TAB, ...(short ? ['Allow', 'Deny'] : [])], from: { tab: t.id, ws: t.workspace } }, 'alert', 'Laki')
    if (!(r instanceof Promise)) return
    void r.then(a => {
      cards.delete(t.id)
      if (a.choice === OPEN_TAB) broadcast({ ev: 'focus', tab: t.id })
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
    const tv: TabView | undefined = state.tabs.includes(t) ? tabView(t, statusOf(t)) : undefined // F273: that tab alone, not the whole view
    const kind = waitKind({ ask: tv?.ask, planAsk: tv?.planAsk, secret: tv?.secret, elicit: tv?.elicit }, o.question)
    const mayNot = kind === 'perm' || !!tv?.planAsk || (!!tv && secretHolds(tv)) || !!tv?.elicit || tv?.ask?.tool === 'ExitPlanMode'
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
