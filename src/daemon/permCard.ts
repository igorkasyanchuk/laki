// A permission card's words (ai.ts aiPermission): what it shows of the tool's input, why it asks, and what Always for this
// bot covers. Pure: test/bot-powers.test.ts
import { fenced } from '../shared/fence.ts'

// what a permission card shows of a tool's input, so what's allowed is what's read: what it's on (a file, a command, an
// address) in its line, again whole below when the line can't hold it as it is (long, several lines, a backtick); its
// other fields as JSON (an MCP tool's, Bash's timeout); a body (a comment it would post) as it goes. Each block up to
// BODY_SHOWN, what's past it counted
const PERM_ON = ['file_path', 'path', 'command', 'url', 'pattern']
const PERM_LINE = 300
export function permShows(i: Record<string, unknown>) {
  const block = (s: string) => `\n\n${fenced(s.slice(0, BODY_SHOWN))}${s.length > BODY_SHOWN ? `\n(${s.length - BODY_SHOWN} more characters)` : ''}`
  const body = typeof i.body === 'string' && i.body.trim() ? i.body : ''
  const key = PERM_ON.find(k => typeof i[k] === 'string' && i[k])
  const rest = Object.fromEntries(Object.entries(i).filter(([k, v]) => k !== key && !(k === 'body' && body) && v !== undefined))
  const some = Object.keys(rest).length > 0
  const on = key ? String(i[key]) : some ? JSON.stringify(rest) : ''
  const whole = on.length <= PERM_LINE && !/[\r\n`]/.test(on)
  const json = some && (key || !whole) ? block(JSON.stringify(rest, null, 2)) : ''
  return { what: whole ? on : `${on.slice(0, PERM_LINE).replace(/`/g, "'").replace(/[\r\n]+/g, ' ')}…`, more: `${key && !whole ? block(on) : ''}${json}${body ? block(body) : ''}` }
}
export const PERM_WHY = 'It needs your OK: Laki AI may use only its laki tools unasked.'
export const LAKI_OP = /^laki_[a-z]+ [a-z]+$/ // L1's asks: a tool and its op (tools.ts allowed)
export const LAKI_WHY = 'It reaches outside Laki or changes something of yours, so it needs your OK.' // L1's asks
export const BODY_SHOWN = 4000 // a permission card's body, whole up to here (tools.ts allowed refuses a longer one)
// Always for this bot's entry: a tool's name, or a shell command's first two words in Claude Code's style (Bash(gh pr:*));
// one that chains or substitutes another (; && | ` $( and a new line) is asked each time
const CHAINED = /[;&|`\n]|\$\(/
const cmdOf = (i: Record<string, unknown>) => String(i.command ?? '').trim()
export const toolKey = (tool: string, i: Record<string, unknown>) => (tool === 'Bash' && cmdOf(i) && !CHAINED.test(cmdOf(i)) ? `Bash(${cmdOf(i).split(/\s+/).slice(0, 2).join(' ')}:*)` : tool)
export function toolOk(key: string, tool: string, i: Record<string, unknown>) {
  const m = /^Bash\((.+):\*\)$/.exec(key)
  if (!m) return key === tool && tool !== 'Bash'
  const c = cmdOf(i)
  return tool === 'Bash' && !CHAINED.test(c) && (c === m[1] || c.startsWith(`${m[1]} `))
}
