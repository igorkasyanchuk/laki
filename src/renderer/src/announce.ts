// screen readers: what agents did, in words, through App's one live region (aria-live polite). useDaemon feeds it where
// Needs you hears of a turn (heard); a line at most every SAY_EVERY, what came meanwhile merged into the next one: each
// new ask "<workspace> needs you: <its choices>", finishes counted ("2 agents finished"), one that
// stopped without finishing by its workspace and why, more of them counted; asked for (sayTools), the tools at work. useDaemon leaves out Quiet,
// a hidden window, muted ones and a private workspace in Recording mode
import type { AiMsg, View } from '../../shared/types'

// U149: a chat with Laki AI or a bot says one line of its own as its turn ends (answer) or it asks (ask, by its name): its thread
// is no live region, whose every streamed piece and whole history were read out
export type Heard = { kind: 'answer'; who: string } | { kind: 'ask'; ws: string; choices?: string[] } | { kind: 'done' } | { kind: 'tool'; ws: string; tool: string } /* C41: settings.sayTools: what its agent runs now */ | { kind: 'stopped'; ws: string; why?: string } // stopped: it ended without finishing: an error, a limit, signed out (C34)
export const SAY_EVERY = 5000

// the line for what came since the last one
export function sayLine(q: Heard[]): string {
  const asks = q.flatMap(h => (h.kind === 'ask' ? [h] : []))
  const done = q.filter(h => h.kind === 'done').length
  const stops = q.flatMap(h => (h.kind === 'stopped' ? [h] : []))
  const parts = asks.map(a => `${a.ws} needs you${a.choices?.length ? `: ${a.choices.join(', ')}` : ''}`)
  if (stops.length === 1) parts.push(`${stops[0].ws} stopped${stops[0].why ? `: ${stops[0].why}` : ''}`)
  else if (stops.length) parts.push(`${stops.length} agents stopped`)
  for (const who of new Set(q.flatMap(h => (h.kind === 'answer' ? [h.who] : [])))) parts.push(`${who} answered`)
  if (done) parts.push(`${done} agent${done === 1 ? '' : 's'} finished`)
  // C41: last, each workspace's tools since the line before, once each, a server's by its own name
  const tools = new Map<string, Set<string>>()
  for (const h of q) if (h.kind === 'tool') tools.set(h.ws, (tools.get(h.ws) ?? new Set()).add(h.tool.replace(/^mcp__(.+?)__/, '$1 ').replaceAll('_', ' ')))
  for (const [ws, l] of tools) parts.push(`${ws} runs ${[...l].join(', ')}`)
  return parts.join('. ')
}

// the queue: the first at once, then at most one line per `every` (a clock of its own for the test)
export function announcer(say: (line: string) => void, o: { every?: number; now?: () => number; after?: (f: () => void, ms: number) => void } = {}) {
  const { every = SAY_EVERY, now = Date.now, after = (f, ms) => void setTimeout(f, ms) } = o
  const q: Heard[] = []
  let last = -Infinity
  let waiting = false
  const flush = () => {
    waiting = false
    if (!q.length) return
    last = now()
    say(sayLine(q.splice(0)))
  }
  return (h: Heard) => {
    q.push(h)
    if (!waiting) (waiting = true), after(flush, Math.max(0, last + every - now()))
  }
}

// App's live region: the line and its count (a new node each time, so the same words are read again)
let said = { line: '', n: 0 }
const subs = new Set<() => void>()
export const sayStore = { on: (f: () => void) => (subs.add(f), () => void subs.delete(f)), now: () => said }
export const heard = announcer(line => ((said = { line, n: said.n + 1 }), subs.forEach(f => f())))

// C41: the tools that began since was (kept up to date here): the view's (Recording mode's private ones out: App), none of a
// muted tab or workspace, none in Quiet or without the setting
export function toolsHeard(was: Map<string, string>, v?: Pick<View, 'tabs' | 'workspaces' | 'settings' | 'dnd'>): Heard[] {
  const on = v?.settings.sayTools === 'on' && !v.dnd
  const got = (on ? v.tabs : []).flatMap(t => {
    const w = v!.workspaces.find(x => x.id === t.workspace)
    if (t.tool === was.get(t.id)) return []
    t.tool ? was.set(t.id, t.tool) : was.delete(t.id)
    return t.tool && w && !t.muted && !w.muted ? [{ kind: 'tool' as const, ws: w.name || w.id, tool: t.tool }] : []
  })
  if (!on) was.clear()
  return got
}
// what a chat's new state says over the one before (none: just loaded, its history says nothing): a question still open
// that wasn't there, or its turn over with an answer or an error
type Chat = { chat: AiMsg[]; busy: boolean }
export function chatSaid(was: Chat | undefined, now: Chat, who: string): Heard | undefined {
  if (!was) return
  const ask = now.chat.findLast(m => m.ask && m.ask.picked === undefined && !m.ask.cont)?.ask
  if (ask && !was.chat.some(m => m.ask?.id === ask.id)) return { kind: 'ask', ws: who, choices: ask.options.slice(0, 4) }
  const last = now.chat.at(-1)?.role
  if (was.busy && !now.busy) return last === 'ai' ? { kind: 'answer', who } : last === 'error' ? { kind: 'stopped', ws: who, why: 'an error' } : undefined
}
// not in Quiet, in Recording mode (a bot's name and its questions are yours) or in a hidden window (App's SayRegion sets it)
let hushed = false
export const hush = (v: boolean) => void (hushed = v)
export const chatHeard = (h: Heard | undefined) => void (h && !hushed && document.visibilityState !== 'hidden' && heard(h))
