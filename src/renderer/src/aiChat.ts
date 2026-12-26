// R154: one of Laki AI's chats as a page follows it (the AI page's, a bot's, a brainstorm's, an extension's): aiState once,
// then its `ai` events' deltas (shared/aiPartial.ts chatNext); a missed one, or a daemon started again: aiState again
import { chatNext, type ChatEv, type ChatHere } from '../../shared/aiPartial'
import type { AiMsg } from '../../shared/types'
import { chatHeard, chatSaid } from './announce'
import { api, type Msg } from './api'

export type AiNow = { chat: AiMsg[]; busy: boolean; ended?: number; queue?: string[]; seenFrom?: number; earlier?: number /* A138: how many it dropped, kept in a file */ }
// chat: its id ('': the AI page's); set: state, aiState's whole answer, or an event's (its chat whole); say: whose it is, and
// its thread, for the line a screen reader hears of it while it's on screen (U149)
export function followChat<D extends AiNow>(chat: string, set: (d: D | AiNow, state?: D) => void, fail: (e: Error) => void, say?: { who: string; el: { current: Element | null } }) {
  let was: AiNow | undefined
  const got = (d: D | AiNow, state?: D) => {
    if (say?.el.current?.checkVisibility?.()) chatHeard(chatSaid(was, d, say.who))
    was = d
    set(d, state)
  }
  let here: ChatHere | undefined
  let asking = false
  let again = false
  let dead = false
  let life = 0 // one more at each connection: an answer from before it says nothing
  const load = () => {
    if (asking) return void (again = true)
    asking = true
    const mine = life
    api
      .call<D & { chatSeq?: number }>('aiState', chat ? { chat } : {})
      .then(d => {
        if (dead) return
        if (mine !== life || (here?.seq !== undefined && d.chatSeq !== undefined && d.chatSeq < here.seq)) return void (again ||= mine !== life) // events came since
        here = { chat: d.chat, seq: d.chatSeq }
        got(d, d)
      }, e => dead || fail(e))
      .finally(() => ((asking = false), again && !dead && ((again = false), load())))
  }
  load()
  const off = api.on((m: Msg) => {
    if (m.ev === 'open') return (here = undefined), life++, load()
    if (m.ev !== 'ai' || (m.of ?? '') !== chat || !(m.chat || m.delta)) return // another chat's, or a streamed partial (A7)
    const next = chatNext(here, m as ChatEv)
    if (!next) return load()
    if (next === here) return
    here = next
    got({ chat: next.chat, busy: m.busy, ended: m.ended, queue: m.queue, seenFrom: m.seenFrom, earlier: m.earlier })
  })
  return { load, off: () => ((dead = true), off()) }
}
