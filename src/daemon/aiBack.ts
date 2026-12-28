// R181: what you had sent to a bot's chats before a restart (the `queued` of its main chat's and its threads' files) goes on
// with no window: each chat with some is loaded as the daemon starts (backStart), and sent once its bot may work: not paused,
// off, snoozed, in its quiet hours nor past its spend a day, none of its chats at work, a free one of AI_AT_ONCE. backGo is
// botsWake's first step, so each turn's end, Resume, a raised limit and the bots' tick look again
import { dayOver } from './cap.ts'
import { readJson } from '../shared/conn.ts'
import { restTill } from '../shared/types.ts'
import { botChat, botChatFile, botIdOf, botMay, botsWake, wakeHooks } from './bots.ts'
import { state } from './core.ts'

type Chats = { load: (chat: string) => void; waits: (chat: string) => boolean; active: (bot: string) => unknown; room: () => number; go: (chat: string) => void }
let chats: Chats | undefined
const waiting = new Set<string>()
const letGo = new Set<string>() // sent by backGo: one refused for want of a free place waits again (ai.ts drain)
export const backAdd = (chat: string) => (waiting.add(chat), void setTimeout(botsWake, 50).unref())
export const backAgain = (chat: string) => letGo.delete(chat) && (backAdd(chat), true)
export function backStart(c: Chats) {
  chats = c
  wakeHooks.back = back
  wakeHooks.waits = () => waiting.size > 0
  for (const b of state.bots ?? [])
    for (const thread of [undefined, ...(b.threads ?? []).filter(t => !t.archived).map(t => t.id)]) {
      const j = readJson<{ queued?: unknown; left?: unknown }>(botChatFile(b.id, thread))
      if ((Array.isArray(j?.queued) && j.queued.length) || j?.left) c.load(botChat(b.id, thread))
    }
}
const may = (id: string) => {
  const b = state.bots?.find(x => x.id === id)
  try {
    return !!b && !restTill(b, Date.now()) && !dayOver() && (botMay(b), true)
  } catch {
    return false // off, Bots or Laki AI off, past its spend a day (or A333: yours)
  }
}
// true: one was sent, its turn about to take its place: botsWake's own asks a moment later
function back() {
  for (const chat of chats ? waiting : []) {
    const id = botIdOf(chat)!
    if (!state.bots?.some(b => b.id === id) || !chats!.waits(chat)) waiting.delete(chat)
    else if (chats!.room() > 0 && !chats!.active(id) && may(id)) {
      waiting.delete(chat), letGo.add(chat), chats!.go(chat)
      return true // one at a time: the next as it's at work
    }
  }
  return false
}
