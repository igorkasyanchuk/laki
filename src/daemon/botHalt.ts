// A185: what a bot missed while your Stop held it (Bot.halted, in state.json: a restart loses none). Stop (bots.ts
// botQuiet) keeps what waited in its queue, how each workspace it stopped following stood, and the tabs it waited on;
// nothing wakes it. Your next message there (botHeard) follows them again, and its turn (ai.ts aiAsk) has one folded Laki
// line in front of it: what waited, each workspace that moved since, each tab that ended. Told once; one still at work is
// waited on again. A thread's Stop (A99) is that thread's alone.
import { followOf } from '../shared/botLive.ts'
import { untrusted } from '../shared/fence.ts'
import type { Bot, BotHalt, Tab } from '../shared/types.ts'
import { followAgain } from './botFollow.ts'
import { botIdOf, botThreadOf, quoteOf, standing, where, wsEvents } from './bots.ts'
import { checks, prOf, rtOf, state } from './core.ts'
import { lastAt } from './reply.ts'
import { save } from './stateSave.ts'

const KEPT_MAX = 20
const BYTES = 6 << 10

const agents = (ws: string) => state.tabs.filter(t => t.workspace === ws && t.kind === 'agent')
const doing = (t: Tab) => (s => (s === 'running' || s === 'waiting' ? s : 'idle'))(rtOf(t.id).status)
function stood(ws: string): BotHalt['ws'][number] {
  const c = checks.get(ws)
  const pr = prOf(ws)
  return { id: ws, tabs: Object.fromEntries(agents(ws).map(t => [t.id, doing(t)])), ...(c && { check: `${c.status} ${c.at}` }), ...(pr && { pr: `${pr.state}/${pr.checks}/${pr.review ?? ''}/${!!pr.conflict}` }) }
}
// its agents' turns by what they do now and when one ended (past a restart: when its last answer was kept); a check or PR not read again yet says nothing
const moved = (was: BotHalt['ws'][number], since: number) => {
  const now = stood(was.id)
  return agents(was.id).some(t => doing(t) !== 'running' && (doing(t) !== (was.tabs[t.id] ?? 'idle') || (rtOf(t.id).endAt ?? lastAt(t.id) ?? 0) > since)) || (!!now.check && now.check !== was.check && !now.check.startsWith('checking')) || (!!now.pr && now.pr !== was.pr)
}
// botQuiet, before it clears them: evs, what its Stop takes out of the queue. An earlier Stop's that you haven't answered goes on
export function halt(b: Bot, evs: readonly BotHalt['evs'][number][], thread?: string) {
  const [old, rest] = [(b.halted ?? []).filter(h => !thread || h.thread === thread), (b.halted ?? []).filter(h => thread && h.thread !== thread)]
  const mine = state.workspaces.filter(w => !w.archived && (f => f?.id === b.id && !f.stopped && (!thread || f.thread === thread))(followOf(w)))
  const tabs = state.tabs.flatMap(t => (t.follows ?? []).filter(f => f.bot === b.id && f.state !== 'told' && (!thread || f.thread === thread)).map(f => ({ id: t.id, f: { ...f } })))
  const had = old.flatMap(h => h.ws)
  const h: BotHalt = {
    at: Math.min(Date.now(), ...old.map(h => h.at)),
    ...(thread && { thread }),
    evs: [...old.flatMap(h => h.evs), ...evs.map(e => ({ ws: e.ws, text: e.text, ...(e.said && { said: e.said }) }))].slice(-KEPT_MAX),
    ws: [...had, ...mine.filter(w => !had.some(x => x.id === w.id)).map(w => stood(w.id))],
    tabs: [...old.flatMap(h => h.tabs), ...tabs],
  }
  b.halted = h.evs.length + h.ws.length + h.tabs.length ? [...rest, h] : rest
  if (!b.halted.length) delete b.halted
}
// botHeard: your word; still: the threads it leaves stopped
export function haltHeard(b: Bot, still: ReadonlySet<string | undefined>) {
  for (const h of b.halted ?? []) if (!h.thread || !still.has(h.thread)) h.back = true
}
// its next turn's (ai.ts aiAsk): the line, once; nothing moved: none
export function haltBack(b: Bot, chat: string): string | undefined {
  const mine = (b.halted ?? []).filter(h => h.back && (!h.thread || h.thread === botThreadOf(chat)))
  if (!mine.length || botIdOf(chat) !== b.id) return
  b.halted = b.halted!.filter(h => !mine.includes(h))
  if (!b.halted.length) delete b.halted
  const lines: string[] = []
  for (const h of mine) {
    const own = new Set(h.ws.map(x => x.id))
    const waited = new Set<string>() // an end that waited in its queue: its workspace's line says it
    for (const e of h.evs) !e.ws || e.said || !own.has(e.ws) ? lines.push(e.text) : waited.add(e.ws)
    for (const was of h.ws) {
      const ws = state.workspaces.find(w => w.id === was.id)
      if (!ws || wsEvents(b.id, ws.id)) continue // deleted; or its own events since say it
      const says = ws.archived ? { what: 'archived meanwhile', quoted: undefined } : waited.has(ws.id) || moved(was, h.at) ? standing(ws, agents(ws.id), true) : undefined
      if (says) lines.push(`- ${where(ws)}, workspace ${ws.id}: ${says.what}${quoteOf(says.quoted)}`)
    }
    for (const { id, f } of h.tabs) {
      const t = state.tabs.find(x => x.id === id)
      const ws = t && state.workspaces.find(w => w.id === t.workspace && !w.archived)
      if (!t || !ws) lines.push(`- ${JSON.stringify(t?.name ?? 'A tab')} you waited on is gone: closed or archived meanwhile`)
      else if (['running', 'waiting'].includes(rtOf(id).status) || t.queue?.length) followAgain(t, f)
      else if (!own.has(ws.id)) (says => says && lines.push(`- ${where(ws)}, workspace ${ws.id}: ${says.what}${quoteOf(says.quoted)}`))(standing(ws, [t], false))
    }
  }
  save()
  if (!lines.length) return
  let cut = 0
  while (lines.length > 1 && Buffer.byteLength(lines.join('\n')) > BYTES) lines.shift(), cut++
  return `[Laki] While you were stopped (since ${new Date(Math.min(...mine.map(h => h.at))).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}). ${untrusted('Quoted text')}\n${cut ? `- ${cut} older one${cut > 1 ? 's' : ''} cut\n` : ''}${lines.join('\n')}`
}
