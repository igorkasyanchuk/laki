// Q15's push to talk (main/floater.ts): the modifier flags it watches and what a hold does, pure so test/hold.test.ts
// covers them. floater.ts keeps the timer and the windows; every decision is holdStep's, and its JXA watch is built from
// these masks, so the two can't drift.
export const HOLD_MS = 200 // held this long it's a hold, not a tap
export const FN_MASK = 0x800000 // NSEventModifierFlagFunction
export const R_ALT_MASK = 0x40 // NX_DEVICERALTKEYMASK: Right Option itself (Left Option is 0x20)
export const OTHER_MASK = 0x160000 // ⇧ 0x20000, ⌃ 0x40000, ⌘ 0x100000: with any, Right Option is a shortcut's, not talk
// a flagsChanged's modifierFlags as the watch says them: 1 Fn, 2 Right Option alone
export const flagsOf = (mask: number) => (mask & FN_MASK ? 1 : 0) | (mask & R_ALT_MASK && !(mask & OTHER_MASK) ? 2 : 0)

export type Hold = { downAt?: number; holding?: boolean; chord?: boolean; follow?: true } // holding: this hold opened the pill; chord: another key went down with it; follow: it began on an open pill that asks (B34)
export type HoldEv = { down: boolean; now: number; pillOpen: boolean; ready: boolean; convo: boolean; followUp?: boolean /* B34: the open pill records the answer to its own question (a reminder's When?) */; timer?: boolean; key?: boolean } // timer: HOLD_MS passed since down; ready: the pill's page has 'talk'; key: a key that isn't a modifier went down while it's held
export type HoldDid = 'none' | 'arm' | 'open' | 'send' | 'close'
// down: arm the timer; the timer: open the pill unless one is open already (left as it is); let go of a hold that opened
// it: send what it heard (its page is ready), close it (not yet: nothing recorded, and the key would be lost), or nothing
// in a conversation (its own turns go on). A tap (let go before the timer) does nothing. A key with it (⌥←, an
// accent): a shortcut's, not talk: the pill it opened closed, nothing sent (a conversation's left as it is), and the
// rest of the hold does nothing. B34: a hold on a pill that asks When? answers it: let go, its words go (a chord or a
// question answered meanwhile: nothing, and that pill, not this hold's, stays)
export function holdStep(s: Hold, ev: HoldEv): { s: Hold; did: HoldDid } {
  const asks = ev.pillOpen && !!ev.followUp && !ev.convo
  if (ev.key) return s.downAt === undefined ? { s, did: 'none' } : s.follow ? { s: { ...s, chord: true }, did: 'none' } : { s: { ...s, chord: true }, did: s.holding && ev.pillOpen && !ev.convo && !s.chord ? 'close' : 'none' }
  if (ev.down && !ev.timer) return { s: { downAt: ev.now, ...(s.holding && { holding: true }) }, did: 'arm' }
  if (ev.down && asks && s.downAt !== undefined && !s.holding && !s.chord) return { s: { ...s, holding: true, follow: true }, did: 'none' }
  if (ev.down) return s.downAt === undefined || s.holding || s.chord || ev.pillOpen ? { s, did: 'none' } : { s: { ...s, holding: true }, did: 'open' }
  if (!s.holding || s.chord || !ev.pillOpen || ev.convo || (s.follow && !asks)) return { s: {}, did: 'none' }
  return { s: {}, did: ev.ready ? 'send' : 'close' }
}
