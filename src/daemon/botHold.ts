// A131: whether a bot may take a task now (shared/botHold.ts, from its spend and its backend's plan), and what a task it
// waits with was about: the workspaces, pull requests and tasks its text names, open as it was given
import { type About, type Hold, holdOf, limitedTill, names } from '../shared/botHold.ts'
import { now } from '../shared/clock.ts'
import { AGENT_NAMES, type Agent, AI_BACKENDS, type Bot, LIMIT_AGENTS } from '../shared/types.ts'
import { botCapToday, botOver, botSpendToday, dayOver, dayView } from './cap.ts'
import { prOf, state } from './core.ts'

export const planHooks: { reset?: (preset: string, now: number) => Promise<number | undefined> } = {} // schedule.ts' reading (main.ts)
let plans: Record<string, number | undefined> = {} // bot → its plan's reset, as last read
const onOf = (b: Bot) => b.backend ?? state.settings?.ai?.backend ?? 'openrouter'
// read before it's asked (a message, a routine) and each tick while something waits; one with fallbacks goes on them itself
export async function planLook(b: Bot) {
  const on = onOf(b)
  const preset = (b.backend ? b.preset : state.settings?.ai?.preset) || on
  const at = on && preset && LIMIT_AGENTS.includes(on) && !b.fallbacks?.length ? await planHooks.reset?.(preset, now()).catch(() => undefined) : undefined
  plans = { ...plans, [b.id]: at }
}
export const limitOf = (b: Bot) => limitedTill(b.limited, onOf(b), now()) // A181
export function holdNow(b: Bot): Hold | undefined {
  const { usd: spent, guess } = botSpendToday(b)
  const until = limitOf(b) ?? plans[b.id]
  const on = onOf(b)
  const month = (o => (o?.why === 'month' ? { spent: o.spent, cap: o.cap, month: true as const } : undefined))(botOver(b))
  return holdOf({ ...(dayOver() && { day: dayView()?.cap ?? state.settings?.dayCap }), spent, cap: botCapToday(b), ...month, guess: !!guess, ...(until && on && { plan: { name: (AGENT_NAMES[on as Agent] ?? AI_BACKENDS[on] ?? on).split(' ')[0], until } }) }, now())
}
const openPr = (ws: string) => (pr => (pr?.state === 'OPEN' ? pr : undefined))(prOf(ws))
export function aboutOf(text: string, from?: Bot): About[] {
  const its = state.workspaces.flatMap((w): About[] => {
    if (w.archived) return []
    const pr = openPr(w.id)
    if (pr?.url && names(text, pr.url)) return [{ pr: pr.url, ws: w.id, name: `PR #${pr.number}` }]
    return names(text, w.id) ? [{ ws: w.id, name: w.name || w.id }] : []
  })
  const tasks = (from?.tasks ?? []).flatMap((t): About[] => (t.state !== 'done' && names(text, t.id) ? [{ task: t.id, name: `task “${t.text.slice(0, 60)}”` }] : []))
  return [...its, ...tasks].slice(0, 10)
}
// '' while any of it is still open; else why it isn't needed
export function aboutOver(about: About[] | undefined, from?: Bot): string {
  const over = (about ?? []).map(a => {
    if (a.task) return from?.tasks?.some(t => t.id === a.task && t.state !== 'done') ? '' : `${a.name} is done or gone`
    const w = state.workspaces.find(x => x.id === a.ws)
    const pr = a.pr && w ? prOf(w.id) : undefined // none: not scanned yet (a start), so not known over; its workspace says then
    if (pr) return pr.state === 'OPEN' ? '' : `${a.name} is ${pr.state.toLowerCase()}`
    return !w ? `${a.name} is gone` : w.archived ? `${a.name} is archived` : ''
  })
  return over.length && over.every(Boolean) ? over.join(', ') : ''
}
