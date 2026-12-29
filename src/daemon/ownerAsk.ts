// A130: a bot's archive, delete, tab closing or relay the user can't be asked about in its chat now (shared/askWay.ts): one
// card, kept in that chat (chat.json: it outlives a restart) with its list and an expiry, and shown by Needs you and the
// Inbox as the bot's question. The user's Yes looks at each item again, does each once, and the bot hears what came of it.
// Nobody but the user answers one: aiAnswer's own gates, a delete and a relay in Laki's window alone
import { randomBytes } from 'node:crypto'
import { askKey, askWay, INBOX_MAX, INBOX_TTL } from '../shared/askWay.ts'
import { now } from '../shared/clock.ts'
import { plainLine } from '../shared/island.ts'
import { type AiAct, type AiAsk, type AiMsg, askOpen, type BotView } from '../shared/types.ts'
import { aiAnswer, aiHooks, changed, doItems, doneWords, tgRpcs, thread } from './ai.ts'
import type { Rpc } from '../shared/tools.ts'
import { botChat, botIdOf, botReport, botThreadOf } from './bots.ts'
import { autoSeen } from './askAuto.ts'
import { phoneBotAsk } from './botPhone.ts'
import { log, prs, state, tabStatus } from './core.ts'

export { autoOf, autoPut } from './askAuto.ts' // A184: a question's own default and time
type Chat = ReturnType<typeof thread>
const ONE: AiAct['kind'][] = ['relay', 'merge', 'automerge', 'ship'] // A189: done as one, by the card's Yes
const boxed = (m: AiMsg) => !!m.ask?.inbox && askOpen(m)
const botOfChat = (chat?: string) => state.bots?.find(b => b.id === botIdOf(chat))
export const toInbox = (chat: string, act?: AiAct['kind'], others = false) => askWay({ never: !!botOfChat(chat)?.never, act, others }) === 'inbox'
const agentsAt = (ws: string) => state.tabs.some(t => t.workspace === ws && t.kind === 'agent' && ['running', 'waiting'].includes(tabStatus(t.id)))
const busyNow = (kind: AiAct['kind'], id: string) => (kind === 'tab' || kind === 'relay' ? ['running', 'waiting'].includes(tabStatus(id)) : agentsAt(id))
const hhmm = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
const waiting = new Map<string, string>() // a card's id → its chat, for the tick and the view
export const seen = new WeakSet<AiAsk>() // the one inboxAnswer looked at and hands to aiAnswer now

export function inboxCard(t: Chat, act: AiAct, text: string, options: string[], left = '') {
  const said = (a: AiAsk) => ({ inbox: a.id, until: hhmm(a.until!), note: `The user has it as one card in Laki's Inbox (${a.id}), until ${hhmm(a.until!)}: nothing is done yet, and not by you. Don't ask it again. End your turn: Laki tells you what came of it.${left}` })
  const open = t.chat.filter(boxed)
  const same = open.find(m => askKey(m.ask!.act!) === askKey(act))
  if (same) return said(same.ask!)
  if (open.length >= INBOX_MAX) throw new Error(`${INBOX_MAX} cards of yours wait in the user's Inbox already: wait for their answers`)
  if (!ONE.includes(act.kind)) act.items ??= [{ id: act.id, label: act.label, ...(act.text !== undefined && { text: act.text }), ...(act.goes && { goes: act.goes }) }] // a result an item, one or many: a restart knows what was done
  const busy = (act.items ?? [act]).flatMap(i => (busyNow(act.kind, i.id) ? [i.id] : []))
  const ask: AiAsk = { id: randomBytes(6).toString('hex'), options, act, inbox: true, until: now() + INBOX_TTL, ...(busy.length && { busy }) }
  const m: AiMsg = { role: 'ai', text: `${text}\n\nValid until ${hhmm(ask.until!)}.`, at: Date.now(), ask }
  t.chat.push(m)
  waiting.set(ask.id, t.id)
  changed(t)
  phoneBotAsk(t.id, m) // M45
  return said(ask)
}
// why an item isn't touched after all, by the state as it is now ('': it may be)
export function inboxStill(ask: AiAsk, kind: AiAct['kind'], id: string) {
  if (kind === 'tab' || kind === 'relay') {
    if (!state.tabs.some(t => t.id === id)) return 'its tab is closed already'
  } else {
    const w = state.workspaces.find(x => x.id === id)
    if (!w || w.archived) return w ? 'it’s archived already' : 'it’s gone already'
  }
  return kind !== 'relay' && busyNow(kind, id) && !ask.busy?.includes(id) ? 'an agent started working there since' : ''
}
// aiAnswer's, for a card of these: who may, its time, then as each card's; the bot hears what came of it, once
export async function inboxAnswer(t: Chat, m: AiMsg, p: Parameters<typeof aiAnswer>[0], rpc: Rpc): Promise<unknown> {
  const ask = m.ask!
  if (tgRpcs.has(rpc)) throw new Error('answer this one in Laki: its card is in the bot’s chat')
  if ((ask.act!.kind === 'delete' || ask.act!.kind === 'relay') && p.window !== true) throw new Error('only in Laki’s window')
  if (ask.until! <= now()) return expire(t, m), { kept: true }
  // A189: hours may have passed: a PR that went red, runs its checks again (a push since), closed or isn't the one it named
  // stays unmerged, its card open
  const pr = ask.act!.kind === 'merge' ? prs.get(ask.act!.id) : undefined
  if (ask.act!.kind === 'merge' && Number(p.n) === 0 && (pr?.state !== 'OPEN' || !ask.act!.label.includes(`#${pr.number}`) || pr.checks === 'fail' || pr.checks === 'cancelled' || pr.checks === 'pending')) throw new Error(pr?.state === 'OPEN' ? `PR #${pr.number}'s checks ${pr.checks === 'pending' ? 'are running again' : 'fail now'}: not merged` : 'its PR is closed or merged already')
  // a ship commits what's there now: not half of what an agent began since
  const not = ask.act!.kind === 'ship' && Number(p.n) === 0 ? inboxStill(ask, 'ship', ask.act!.id) : ''
  if (not) throw new Error(`not shipped: ${not}`)
  waiting.delete(ask.id)
  seen.add(ask)
  try {
    const r = aiAnswer(p, rpc) // it looks at seen before its first await
    seen.delete(ask)
    return await r
  } finally {
    if (ask.picked !== undefined) tell(t, ask)
    else waiting.set(ask.id, t.id) // refused (the chat at work): the card stays
  }
}
function tell(t: Chat, ask: AiAsk) {
  const last = t.chat.findLast(x => x.role === 'ai' || x.role === 'error')
  botReport(botIdOf(t.id)!, `The user answered your card (${ask.id}), “${ask.picked}”: ${(last?.text ?? '').replace(/\s+/g, ' ').slice(0, 600)}`, undefined, botThreadOf(t.id))
}
function expire(t: Chat, m: AiMsg) {
  m.ask!.picked = 'Not answered in time'
  waiting.delete(m.ask!.id)
  t.chat.push({ role: 'ai', text: 'Not answered in time: nothing was done.', at: Date.now() })
  changed(t)
  botReport(botIdOf(t.id)!, `Your card (${m.ask!.id}) wasn't answered in time: nothing was done. Ask again only if it still matters.`, undefined, botThreadOf(t.id))
}
// the view's (bots.ts botsView): a bot's cards that wait, in any chat of its, the oldest first
export const inboxOf = (bot: string): NonNullable<BotView['cards']> =>
  [...waiting].flatMap(([id, chat]) => {
    const m = botIdOf(chat) === bot ? thread(chat).chat.find(x => x.ask?.id === id && boxed(x)) : undefined
    const i = m?.ask?.act?.items
    return m ? [{ id, at: m.at, until: m.ask!.until!, text: `${plainLine(m.text.split('\n')[0], 160)}${i ? ` ${i.map(x => x.label).join(', ')}` : ''}`.slice(0, 300), ...(botThreadOf(chat) && { thread: botThreadOf(chat) }), ws: (i ?? [m.ask!.act!]).map(x => state.tabs.find(t => t.id === x.id)?.workspace ?? x.id) }] : []
  })
// botWork.ts botsTick
export function inboxTick(at = now()) {
  for (const [id, chat] of [...waiting]) {
    if (!botOfChat(chat)) waiting.delete(id)
    else (t => (m => (!m ? waiting.delete(id) : m.ask!.until! <= at && expire(t, m)))(t.chat.find(x => x.ask?.id === id && boxed(x))))(thread(chat))
  }
}
// as the daemon starts (bots.ts botsWire): the cards still open, and a Yes it was stopped in the middle of: what's done
// stays done, the one under way is looked at, the rest go on
export function inboxBack() {
  for (const b of state.bots ?? [])
    for (const chat of [botChat(b.id), ...(b.threads ?? []).filter(x => !x.archived).map(x => botChat(b.id, x.id))]) {
      const t = thread(chat)
      autoSeen(chat, t.chat)
      for (const m of t.chat) {
        if (boxed(m)) waiting.set(m.ask!.id, chat)
        const a = m.ask?.inbox && m.ask.picked === m.ask.options[0] ? m.ask.act : undefined
        const rest = a?.items?.filter(i => !i.said || i.said === '…') ?? []
        if (!a || !rest.length) continue
        for (const i of rest) if (i.said === '…' && inboxStill(m.ask!, a.kind, i.id).endsWith('already')) i.said = doneWords(a)
        log(`bot ${b.name}: its card ${m.ask!.id} goes on after a restart: ${rest.length} left`)
        void doItems(t, m, rest.filter(i => i.said !== doneWords(a)), aiHooks.local!).then(() => tell(t, m.ask!), e => log(`card ${m.ask!.id}: ${(e as Error).message}`))
      }
    }
  inboxTick()
}
