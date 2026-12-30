// R374: an answer you pressed on a plain question that never got to it (ai.ts aiAnswer): nothing of its turn began (a plan's
// limit, no network, no key), so the bot never read it: its line goes, the card is open again and the chat says why. Not one
// you stopped, one that did something, or one sent together with others (they stay in the chat, read next turn).
// ponytail: one a restart sent on isn't watched: its error says the words
import type { thread } from './ai.ts'
import { changed, routeInner } from './ai.ts'
import type { AiMsg } from '../shared/types.ts'
import { botIdOf } from './bots.ts'
import { state } from './core.ts'

export function answerBack(t: ReturnType<typeof thread>, m: AiMsg, said: string, pick: string, busy: () => boolean) {
  const ask = m.ask!
  const after = () => t.chat.slice(t.chat.indexOf(m) + 1).filter(x => x.role === 'user')
  const [atWork, before] = [busy(), t.queue?.length ?? 0]
  const failed = (e?: Error & { calls?: number; stopped?: boolean }) => {
    if (!e) return
    const own = after().find(x => x.text === said)
    if (ask.picked !== pick || e.stopped || e.calls || (!own && after().some(x => x.text.includes(said)))) return
    if (own) t.chat = t.chat.filter(x => x !== own)
    delete ask.picked, delete ask.picks
    if (t.chat.at(-1)?.role === 'error') t.chat.pop()
    routeInner.say(t.id, 'error', `Your answer didn't get to ${state.bots?.find(b => b.id === botIdOf(t.id))?.name ?? 'the AI'}: ${e.message}. The question is open again: press it once more`)
    changed(t)
  }
  return { said, failed, took: () => (!atWork && busy()) || (t.queue?.length ?? 0) > before } // took: in a turn now, or in the queue
}
