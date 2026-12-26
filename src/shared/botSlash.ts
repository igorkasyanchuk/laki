// F75: slash commands in a bot's chat, pure: what a message is one, and why one can't run. They run in Laki (botWork.ts
// botSlash; /tasks: the page), with no model turn, while the bot works too
export const SLASH = [
  { name: 'task', arg: '<text>', hint: 'add a task to its list' },
  { name: 'tasks', hint: 'open its Tasks' },
  { name: 'fresh', hint: 'start a fresh chat, this one under Previous chats' },
  { name: 'snooze', arg: '<30m|2h|off>', hint: 'its own turns wait that long' },
  { name: 'stop', hint: "stop what this chat's answering" },
  { name: 'remember', arg: '<text>', hint: 'keep a line in its memory, as you wrote it', cap: 'bot.slash2' },
  { name: 'goal', arg: '<text|off>', hint: 'its goal; alone: what it is now', cap: 'bot.slash2' },
  { name: 'cost', hint: 'what it spent today and this month', cap: 'bot.slash2' },
] as const
// A123: those a daemon of before API 453 doesn't know
export const slashNew = (cmd: string) => SLASH.some(s => s.name === cmd && 'cap' in s)
export type Slash = { cmd: (typeof SLASH)[number]['name']; arg: string }

// the whole message one line that starts with a command it knows; else a message like any (/usr/bin, /help, two lines)
export function parseSlash(text: string): Slash | undefined {
  const m = /^\/([a-z]+)(?:[ \t]+(.*))?$/.exec(text.trim())
  const cmd = SLASH.find(s => s.name === m?.[1])?.name
  return cmd && { cmd, arg: (m![2] ?? '').trim() }
}
// 30m, 2h: how long; off: 0; anything else: undefined
export function snoozeOf(v: string): number | undefined {
  const m = /^(\d{1,5})(m|h)$/.exec(v)
  return v === 'off' ? 0 : (m && Number(m[1]) * (m[2] === 'h' ? 3600e3 : 60e3)) || undefined
}
// why it can't run as typed, in the words shown under the box
export function slashNo({ cmd, arg }: Slash, thread?: boolean): string | undefined {
  if (cmd === 'task') return arg ? undefined : '/task <text>: which task?'
  if (cmd === 'snooze') return snoozeOf(arg) === undefined ? '/snooze 30m, 2h or off' : undefined
  if (cmd === 'remember') return arg ? undefined : '/remember <text>: what?'
  if (cmd === 'goal') return undefined
  if (arg) return `/${cmd} takes nothing after it${cmd === 'tasks' ? ': /task <text> adds one' : ''}`
  if (cmd === 'fresh' && thread) return "/fresh is for the main chat: start another thread, or close this one"
  return undefined
}
