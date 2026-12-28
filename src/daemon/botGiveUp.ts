// A140: a bot that gives up on a workspace (WAKE_MAX wake-ups, or idleMax in a row that changed nothing: bots.ts botsWake)
// asks you, on a card in the chat that follows it: why, and where the workspace's PR and checks stand (what Laki knows
// already, no GitHub call). Go on: followed again from 0, with one wake-up of where it stands; Let it go: never woken for
// it. One open card a chat: the next workspace joins it. It holds no other event (types.ts askHolds); your own message
// follows them again, as ever (botHeard), and closes it. Never ask: the line it always said, no card
import { plainLine } from '../shared/island.ts'
import { type AiMsg, askOpen, type Bot, type PR, type Workspace, wsShown } from '../shared/types.ts'
import { aiCardNow, aiWake, routeInner } from './ai.ts'
import { capPick } from './botCapEnd.ts'
import { queuePick } from './botQueue.ts'
import { botChat, botsCatchUp, botsWake } from './bots.ts'
import { prOf, state } from './core.ts'

const GO = ['Go on', 'Let it go']
const cards = (chat: string) => aiWake.msgs(chat).filter(m => askOpen(m) && m.ask!.act?.kind === 'follow')
// a pick on one is that card's alone, no message to the bot: botHeard would follow every other one again, and close their
// cards (main.ts aiAnswer)
export const giveUpCard = (chat: string, id: unknown) => cards(chat).some(m => m.ask!.id === id)
const prWords = (pr?: PR) => {
  if (!pr) return 'no PR yet'
  const red = (pr.list ?? []).filter(c => c.state === 'fail').map(c => plainLine(c.name, 40))
  return `PR #${pr.number}: ${pr.state.toLowerCase()}${pr.checks === 'fail' ? `, checks failed${red.length ? ` (${red.slice(0, 3).join(', ')}${red.length > 3 ? ` and ${red.length - 3} more` : ''})` : ''}` : pr.checks === 'pending' ? ', checks running' : pr.checks === 'pass' ? ', checks passed' : ''}`
}
const about = (m: AiMsg) => m.ask!.act!.ids?.[0]?.includes(':') // A187, A332: its queue's (botQueue.ts) or its cap's (botCapEnd.ts): of no workspace
const row = (w: Workspace, why: string) => `- ${plainLine(wsShown(w), 80)}: ${why}. ${prWords(prOf(w.id))}.`

export function gaveUp(b: Bot, chat: string, w: Workspace, why: string) {
  if (b.never) return aiWake.say(chat, `I stop following ${wsShown(w)}: say continue`)
  const open: AiMsg | undefined = cards(chat).findLast(m => !about(m))
  if (!open) return aiCardNow(chat, `I stopped following this, and need your word to go on:\n${row(w, why)}`, GO, { kind: 'follow', id: b.id, ids: [w.id], label: b.name })
  const act = open.ask!.act!
  open.text = `${open.text.split('\n').filter(l => !l.startsWith(`- ${plainLine(wsShown(w), 80)}: `)).join('\n')}\n${row(w, why)}`
  act.ids = [...new Set([...(act.ids ?? []), w.id])]
  open.at = Date.now()
  routeInner.changed(chat)
}
// its pick (ai.ts aiAnswer), through rpc, its caller's (a phone's at its level: S85): what's said in the chat
export async function giveUpPick(bot: string, ids: string[], n: number, rpc: (method: string, params: unknown) => Promise<unknown>) {
  if (ids[0]?.startsWith('cap:')) return capPick(bot, ids, n, rpc)
  if (ids[0]?.startsWith('task:')) return queuePick(bot, ids[0].slice(5), n, rpc)
  const there = ids.flatMap(id => state.workspaces.find(w => w.id === id && !w.archived) ?? [])
  if (!there.length) return 'Nothing to follow there any more: archived or deleted since.' // either pick closes it
  const names = there.map(w => wsShown(w)).join(', ')
  for (const w of there) await rpc('botFollow', { id: bot, ws: w.id, on: n === 0 })
  if (n !== 0) return `Left ${names} alone.`
  botsCatchUp(bot)
  setImmediate(botsWake)
  return `Following ${names} again.`
}
// your message to it follows them again: its other chats' cards are answered by it too (the chat's own: aiAsk)
export function giveUpsDone(b: Bot, but?: string) {
  for (const chat of [botChat(b.id), ...(b.threads ?? []).filter(t => !t.archived).map(t => botChat(b.id, t.id))]) {
    if (chat === but) continue
    const open = cards(chat)
    for (const m of open) m.ask!.picked = 'Answered in words'
    if (open.length) routeInner.changed(chat)
  }
}
