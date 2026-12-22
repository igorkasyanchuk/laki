// what a message typed into an agent becomes: the daemon types it (queue.ts), the window's queue strip says how it goes
// (panels.tsx QueueStrip): one rule for both (U98)
// no escapes (a \x1b[201~ in it would end the paste and type the rest as keys), nor other controls (a CI log's
// ⌃C or ⌃D would be keys to the agent): only tab and newline stay
export const noKeys = (t: string) => t.replace(/\x1b(\[[0-?]*[ -/]*[@-~])?/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')
// a slash command or a ! shell line, as it's typed: on its own at a turn's end, never inside another message (Send all's)
export const sendsAlone = (t: string) => /^\s*[/!]/.test(noKeys(t))
