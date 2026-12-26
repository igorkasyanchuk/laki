// what a message typed into an agent becomes: the daemon types it (queue.ts), the window's queue strip says how it goes
// (panels.tsx QueueStrip): one rule for both (U98)
// no escapes (a \x1b[201~ in it would end the paste and type the rest as keys), nor other controls (a CI log's
// ⌃C or ⌃D would be keys to the agent): only tab and newline stay
export const noKeys = (t: string) => t.replace(/\x1b(\[[0-?]*[ -/]*[@-~])?/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')
// R165: why a message of yours waits in Laki's queue, said by the strip, the Reader's button and the send's reply. Laki's
// queue: the agent hasn't got it yet. Delivered: typed into its turn, the agent gets to it later (never "read": only its
// chat says that)
export type QueueFacts = { status: string; limit?: number; asleep?: boolean; queueHeld?: boolean; heldWhy?: 'failed'; steers?: boolean; menu?: boolean; over?: boolean; typing?: number /* R184: half a line of yours in its box, since your last key there */ }
const HALF_OLD = 10 * 60_000
export const queueWhy = (t: QueueFacts) =>
  t.queueHeld ? (t.heldWhy === 'failed' ? 'paused: the last turn failed' : 'Stop all paused it') : t.over ? 'its workspace is over its spend cap' : t.limit ? 'it is at its plan limit' : t.asleep ? 'it is waking up' : t.status === 'waiting' || t.menu ? 'it asks you something' : t.typing ? (Date.now() - t.typing > HALF_OLD ? `words you typed in its box ${Math.round((Date.now() - t.typing) / 60_000)} minutes ago hold it: send or clear them there` : 'you are typing in its box') : t.steers ? 'an earlier one waits there' : 'it goes as this turn ends'
export type Sent = { queued?: number; steered?: boolean; over?: boolean; why?: string } | null | undefined // a send's reply
export const sentWords = (r: Sent, name: string) =>
  r?.queued ? `In Laki's queue for ${name}: ${r.why ?? (r.over ? queueWhy({ status: '', over: true }) : 'it goes as this turn ends')}` : r?.steered ? `Delivered: ${name} gets to it later` : `Sent to ${name}`
// a slash command or a ! shell line, as it's typed: on its own at a turn's end, never inside another message (Send all's)
export const sendsAlone = (t: string) => /^\s*[/!]/.test(noKeys(t))
