// F116: what a chat search left out, in a line (Search's window, laki search)
import { AGENT_NAMES, type Agent, type ChatSkip } from './types.ts'

const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0])
export function skipSays(skipped: ChatSkip[]): string {
  const hosts = skipped.filter(x => x.host).map(x => `${x.host} (${x.n} workspace${x.n > 1 ? 's' : ''}, over SSH)`)
  const agents = skipped.filter(x => x.agent).map(x => AGENT_NAMES[x.agent as Agent] ?? x.agent!)
  return `Not searched: ${[...hosts, ...(agents.length ? [`${list(agents)}'s chats before their last answer`] : [])].join('; ')}.`
}
