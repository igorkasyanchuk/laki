// A189: what a bot does by itself of Merge, Ship and Archive on a turn that isn't your own message (Bot.acts, its Settings ›
// Permissions, the window's alone): 'self' (by itself), 'ask' (your card) or 'never'. Unset: by itself as ever, but a PR with
// no checks at all is asked about. Your own message in its chat always goes. A365: another bot's ask is a card, unless you ticked
// Also when another bot asks there (handed: merge and archive, off by default). Pure (test/act-may.test.ts)
import type { Bot, BotActMay, BotActs } from './types.ts'

export const BOT_ACTS = ['merge', 'ship', 'archive'] as const
export const ACT_MAYS: BotActMay[] = ['self', 'ask', 'never']
export type BotDoes = (typeof BOT_ACTS)[number]
export const HANDED = ['merge', 'archive'] as const
// where the user allows it, as a refusal and the prompt say it
const WHERE = 'Settings › Permissions › On its own work'
const DOES = { merge: ['merges', 'not merged'], ship: ['ships', 'not shipped'], archive: ['archives', 'not archived'] } as const
export type ActGate = 'go' | 'card' | 'inbox' | { no: string }
// own: your message's turn; other: a workspace it didn't start (asked about, or refused with never ask, as ever); handed: its
// turn is another bot's or an agent's ask; byBot: another bot's, of something that loses no files; bare: a PR without a check
export function actGate(kind: BotDoes, b: Pick<Bot, 'acts' | 'never'> | undefined, o: { own: boolean; other: boolean; handed: boolean; byBot?: boolean; bare?: boolean; what: string }): ActGate {
  if (o.own || !b) return o.own ? 'go' : 'card'
  const set = b.acts?.[kind]
  const [does, not] = DOES[kind]
  if (set === 'never') return { no: `The user's setting: you never ${does.replace(/s$/, '')} by yourself, only when their own message says so: ${o.what} ${not}. Say so in a line` }
  if (o.other) return 'card'
  if (set === 'ask') return b.never ? 'inbox' : 'card'
  const bare = o.bare && set !== 'self'
  if (bare && b.never) return { no: `${o.what} has no checks at all and never ask is on: ${not}. Say so in a line, and that the user can allow it: your ${WHERE} › Merge: By itself, checks or not` }
  return bare || (o.handed && !(o.byBot && handedOn(b.acts, kind))) ? 'card' : 'go'
}
// A365: ticked, and only beside By itself: Asks me and Never hold for everyone's ask
export const handedOn = (a: BotActs | undefined, kind: BotDoes) => (kind === 'merge' || kind === 'archive') && a?.handed?.[kind] === true && (a[kind] ?? 'self') === 'self'
export const actsOk = (v: unknown): BotActs | undefined => {
  const o = Object.fromEntries(BOT_ACTS.flatMap(k => (ACT_MAYS.includes((v as BotActs | null)?.[k]!) ? [[k, (v as BotActs)[k]]] : []))) as BotActs
  const handed = Object.fromEntries(HANDED.flatMap(k => ((v as BotActs | null)?.handed?.[k] === true ? [[k, true]] : [])))
  if (Object.keys(handed).length) o.handed = handed
  return Object.keys(o).length ? o : undefined
}
// the prompt's sentence (bots.ts botSystem)
export function actsSay(a: BotActs = {}) {
  const by = (m: BotActMay) => BOT_ACTS.filter(k => (a[k] ?? 'self') === m).map(k => (k === 'merge' ? 'merge a green PR' : k))
  const list = (xs: readonly string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' or $1')
  const [self, ask, never] = ACT_MAYS.map(by)
  const S = list(self)
  const handed = HANDED.filter(k => handedOn(a, k))
  return [
    self.length && `${S[0].toUpperCase()}${S.slice(1)} on your own when the task calls for it (its target clear: one PR in play, a name)${self.length > 0 && a.merge === undefined ? `; a PR with no checks at all is the user's Yes (they can allow it: your ${WHERE} › Merge: By itself, checks or not)` : ''}`,
    handed.length && `another bot may ask you to ${list(handed)} a workspace you started too`,
    ask.length && `the user's setting: to ${list(ask)} you ask first, by Laki's card (call the tool: it puts it up)`,
    never.length && `the user's setting: never ${list(never)} by yourself, only when their own message says so`,
  ].filter(Boolean).join('; ')
}
