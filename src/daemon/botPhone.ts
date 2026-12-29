// M45: a bot's question to you, and its Done:, on the phone's ways out (phone.ts send: the webhook, Telegram, Slack), as an
// agent's: once each, by the bot's Notifications (off: none; asks: no Done), never under Quiet, about a workspace Recording mode
// hides or that's muted, or while you're at the Mac (a question goes after pushAfter, if it's still open). A plain question's options are
// buttons where taps come back; a card Laki acts on, a permission, several questions: their words, answered in Laki. A
// tap is no word of the user's own (aiAnswer's origin). Called as each is born (bots.ts botTurnEnd, doneUp; ai.ts, ownerAsk.ts
// for the ones a turn waits on or leaves behind), so a restart sends none again.
import { autoPhone, WAIT, WAITS } from '../shared/askAuto.ts'
import { cardOpts } from '../shared/botLive.ts'
import { type AiMsg, askOpen, type Bot } from '../shared/types.ts'
import { aiAnswer, aiHooks, thread } from './ai.ts'
import { botAskWait } from './askAuto.ts'
import { botOf } from './bots.ts'
import { log, state } from './core.ts'
import { botAskHooks, hidden, holding, ON_MAC, ownMute, quiet, rowOf, send, to } from './phone.ts'
import { redact } from './share.ts'

export type Shown = 'telegram' | 'slack' // the way out that has it already: a message there asked, and its thread shows it
const TAP = "a tap on the user's phone"
// a bot's question as it is now, picked or not. Never by aiState: that reads the whole call log, and this is asked at each
// view change (phone.ts prune)
export const botAskNow = (chat: string, id: string): AiMsg | undefined => {
  try {
    return thread(chat).chat.find(m => m.ask?.id === id)
  } catch {} // its bot or thread is gone
}
const cardAt = (chat: string, id: string) => (m => (m && askOpen(m) ? m : undefined))(botAskNow(chat, id))
const wsOf = (ids: string[]) => ids.flatMap(id => state.workspaces.find(w => w.id === id) ?? [])
// Recording mode: one that names no workspace may name a private one
const secret = (ids: string[]) => (l => (l.length ? l.some(hidden) : !!state.settings?.recording))(wsOf(ids))
const without = (t: ReturnType<typeof to>, shown?: Shown) => ({ ...t, ...(shown === 'telegram' && { tg: false }), ...(shown === 'slack' && { sl: false }) })

export function phoneBotAsk(chat: string, m: AiMsg, shown?: Shown) {
  const b = botOf(chat)
  const ask = m.ask
  if (!b || !ask || ask.cont || ask.picked !== undefined) return
  botAskHooks.open = (chat, id) => !!cardAt(chat, id)
  // M55: its time, for the messages it's in: the line, and whether Wait for me is still something to say
  botAskHooks.auto = (chat, id) => (a => ({ by: (a && redact(autoPhone(a))) || WAITS, timed: !!a?.auto && !a.auto.done, done: !!a?.auto?.done }))(botAskNow(chat, id)?.ask)
  botAskHooks.wait = (chat, id) => botAskWait({ chat, id })
  botAskHooks.pick = (chat, id, n) => aiAnswer({ chat, id, n, origin: TAP }, aiHooks.local!)
  const about = [...(ask.about ?? []), ...(ask.act?.items ?? (ask.act ? [ask.act] : [])).map(i => i.id)]
  const ws = wsOf(about)[0]
  const go = () => {
    const now = state.bots?.find(x => x.id === b.id)
    const t = without(rowOf(to('waiting', false, ws?.id), ask.perm ? 'perm' : 'ask'), shown)
    if ((!t.hook && !t.tg && !t.sl) || !now || now.notify === 'off' || !cardAt(chat, ask.id) || quiet(ws, true) || ownMute(ws) || secret(about)) return
    const plain = !ask.act && !ask.perm && !ask.questions && !cardOpts(ask.options).more && ask.options.every(l => redact(l) === l)
    const text = [m.text, ...(ask.questions?.map(q => `• ${q.text}`) ?? []), !plain && ON_MAC].filter(Boolean).join('\n')
    const by = redact(autoPhone(ask))
    const wait = plain && ask.auto ? ask.options.length + 1 : undefined
    send(t, { event: 'waiting', workspace: ws ? ws.name || ws.id : 'Laki', tab: '', agent: now.name, title: `${now.name} asks you`, question: redact(text).slice(0, 500), ...(by && { by, wait }), ...(plain && { options: [...ask.options.map((label, i) => ({ n: i + 1, label })), ...(wait ? [{ n: wait, label: WAIT }] : [])] }) }, plain ? { bot: { chat, id: ask.id }, key: JSON.stringify(ask.options) } : undefined, { what: `bot ${now.name}` })
  }
  if (!holding()) return go()
  log(`push held: ${b.name} asks, you're at the Mac: to the phone in ${state.settings?.pushAfter ?? 90} s if it still does`)
  setTimeout(go, Number(process.env.LAKI_PUSH_HOLD_MS) || (state.settings?.pushAfter ?? 90) * 1000).unref()
}
// one nothing speaks against (bots.ts against); a helper's goes to its lead
export function phoneBotDone(b: Bot, text: string, ws: string[], shown?: Shown) {
  const t = without(to('done'), shown)
  const its = wsOf(ws)
  if ((!t.hook && !t.tg && !t.sl) || b.notify || b.under || quiet() || holding() || secret(ws) || (its.length && its.every(ownMute))) return
  send(t, { event: 'done', workspace: its.map(w => w.name || w.id).join(', ') || 'Laki', tab: '', agent: b.name, title: `${b.name}: done`, question: redact(text.trim().replace(/^Done:\s*/i, '')).slice(0, 500) }, undefined, { what: `bot ${b.name}` })
}
