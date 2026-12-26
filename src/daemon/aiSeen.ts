// A133: what a CLI's own session (claude -p, codex exec, an ACP agent) hasn't heard of its chat: all of it when the chat
// has no session under that key (a fallback after a limit, another profile or backend, one that's gone), else what was
// said since its last turn there. Told before the ask, as data (botRoute.ts retold). seen: up to when each key's session
// knows, kept in the chat's file; none beside a session (a chat from before): it counts as up to date
import type { AiMsg } from '../shared/types.ts'
import { earlier } from './ai.ts'
import { heard, retold } from './botRoute.ts'

type Chat = { chat: AiMsg[]; resume: Record<string, string | undefined>; seen?: Record<string, number> }
// before: the chat up to this ask
export function missing(t: Chat, key: string, before: AiMsg[]): string {
  if (!t.resume[key]) {
    ;(t.seen ??= {})[key] = 0 // its first turn may fail with a session begun: still to be told
    return retold(earlier(before))
  }
  const at = t.seen?.[key]
  return at === undefined ? '' : retold(earlier(heard(before).filter(m => m.at > at)), 'Said in this chat since your last turn in it')
}
// a turn on it ended well: it knows the chat to its end
export const seenAll = (t: Chat, key: string) => void ((t.seen ??= {})[key] = t.chat.at(-1)?.at ?? 0)
