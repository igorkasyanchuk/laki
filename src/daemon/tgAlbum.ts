// M49: a Telegram album: its photos come as messages of their own with one media_group_id (the words on one of them),
// gathered for a moment and handed on as one, in the order they were sent.
// ponytail: a restart within that moment loses the album (Telegram has it as read)
import type { TgMessage } from './telegram.ts'

const WAIT_MS = Number(process.env.LAKI_TG_ALBUM_MS) || 1500
const PARTS = 10 // Telegram's own most
const open = new Map<string, { parts: TgMessage[]; timer: NodeJS.Timeout; go: () => void }>()
const keyOf = (m: TgMessage) => `${m.chat.id}:${m.message_thread_id ?? ''}:${m.media_group_id}`

export function albumOf(parts: TgMessage[]): TgMessage {
  const album = [...parts].sort((a, b) => a.message_id - b.message_id)
  return { ...album[0], caption: album.find(p => p.caption?.trim())?.caption, album }
}
export function albumAdd(m: TgMessage, take: (m: TgMessage) => void) {
  const key = keyOf(m)
  const x = open.get(key) ?? { parts: [], timer: setTimeout(() => {}, 0), go: () => {} }
  x.parts.push(m)
  x.go = () => (clearTimeout(x.timer), open.delete(key), take(albumOf(x.parts)))
  clearTimeout(x.timer)
  open.set(key, x)
  if (x.parts.length >= PARTS) x.go()
  else x.timer = setTimeout(x.go, WAIT_MS)
}
