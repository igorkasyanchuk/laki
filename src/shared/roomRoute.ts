// X11: a Room's router, pure and deterministic (no AI): who a message in a bot group's room goes to. @everyone: every
// member; @Name (one or more, a member's name, case aside): those; else its topics' words (each a whole word, case
// aside): exactly one member's: that one; none or several: the fallback if it's a member, else needMention (the draft
// stays: "Name a bot with @")
export type RoomMember = { id: string; name: string; topics?: string[] }
export type RoomRoute = { to: string[]; why: 'everyone' | 'mention' | 'topic' | 'fallback'; everyone?: true } | { needMention: true; why: 'none' | 'tie' }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const word = (w: string) => new RegExp(`(?<![\\w@])${esc(w.trim())}(?!\\w)`, 'i')
export const mentioned = (text: string, name: string) => new RegExp(`(?<!\\w)@${esc(name)}(?!\\w)`, 'i').test(text)

export function routeRoom(text: string, members: RoomMember[], fallback?: string): RoomRoute {
  if (/(?<!\w)@everyone(?!\w)/i.test(text)) return { to: members.map(m => m.id), why: 'everyone', everyone: true }
  // longest names first: "@Ops Lead" isn't "@Ops" too
  const named: string[] = []
  let rest = text
  for (const m of [...members].sort((a, b) => b.name.length - a.name.length))
    if (mentioned(rest, m.name)) named.push(m.id), (rest = rest.replace(new RegExp(`@${esc(m.name)}`, 'gi'), ' '))
  if (named.length) return { to: members.filter(m => named.includes(m.id)).map(m => m.id), why: 'mention' }
  const hit = members.filter(m => m.topics?.some(t => t.trim() && word(t).test(text)))
  if (hit.length === 1) return { to: [hit[0].id], why: 'topic' }
  if (fallback && members.some(m => m.id === fallback)) return { to: [fallback], why: 'fallback' }
  return { needMention: true, why: hit.length ? 'tie' : 'none' }
}
