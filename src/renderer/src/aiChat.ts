// R154: one of Laki AI's chats as a page follows it (the AI page's, a bot's, a brainstorm's, an extension's): aiState once,
// then its `ai` events' deltas (shared/aiPartial.ts chatNext); a missed one, or a daemon started again: aiState again
import { chatNext, type ChatEv, type ChatHere } from '../../shared/aiPartial'
import type { AiMsg } from '../../shared/types'
import { api, type Msg } from './api'

export type AiNow = { chat: AiMsg[]; busy: boolean; ended?: number; queue?: string[]; seenFrom?: number }
// chat: its id ('': the AI page's); set: state, aiState's whole answer, or an event's (its chat whole)
export function followChat<D extends AiNow>(chat: string, set: (d: D | AiNow, state?: D) => void, fail: (e: Error) => void) {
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
        set(d, d)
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
    set({ chat: next.chat, busy: m.busy, ended: m.ended, queue: m.queue, seenFrom: m.seenFrom })
  })
  return { load, off: () => ((dead = true), off()) }
}
