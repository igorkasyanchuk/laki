// M48: what Telegram kept while this Mac slept: messages too old to act on (telegram.ts STALE) wait here for one tap, never
// sent by themselves. In memory, the newest LATE_MAX for a day; /new, /stop and /stopall are never kept, only named
import { randomBytes } from 'node:crypto'
import type { TgMessage } from './telegram.ts'
import { albumOf } from './tgAlbum.ts'

const LATE_MAX = 20
const LATE_MS = 24 * 3600e3
const NEVER = /^\/(new|stop|stopall)(?:@\w+)?(?:\s|$)/i
let list: { m: TgMessage; at: number }[] = []
let never: string[] = []
let over = 0 // past LATE_MAX
let id = '' // the last summary's; a tap on an older one is no answer
let told = true

export function lateAdd(m: TgMessage, now = Date.now()) {
  const no = NEVER.exec(m.text?.trim() ?? '')?.[1].toLowerCase()
  const album = m.media_group_id ? list.find(x => x.m.media_group_id === m.media_group_id) : undefined // M49: one message
  if (no) never.push(`/${no}`)
  else if (album) album.m = albumOf([...(album.m.album ?? [album.m]), m])
  else {
    list = [...list.filter(x => now - x.at < LATE_MS), { m, at: now }]
    over += Math.max(0, list.length - LATE_MAX)
    list = list.slice(-LATE_MAX)
  }
  told = false
}
const words = (m: TgMessage) => (t => (t.length > 60 ? `${t.slice(0, 59)}…` : t))((m.text ?? m.caption ?? '').replace(/\s+/g, ' ').trim()) || (m.voice || m.audio ? '🎙 a voice note' : m.photo?.length ? (m.album ? `${m.album.length} photos` : 'a photo') : (m.document?.file_name ?? 'a message'))
const when = (s: number, now: number) => (d => `${d.toDateString() === new Date(now).toDateString() ? '' : `${d.toLocaleDateString([], { weekday: 'short' })} `}${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`)(new Date(s * 1000))
// once what waited is read: one answer for all of it (esc: Telegram's HTML); id: its buttons', none when nothing can be sent
export function lateSay(esc: (s: string) => string, now = Date.now()): { text: string; id?: string; topic?: number } | undefined {
  if (told) return
  told = true
  const n = list.length
  const lines = [
    n && `Laki was off when you sent ${n === 1 ? 'this' : `these ${n} messages`}. Not sent yet:`,
    ...list.map(x => `• <i>${when(x.m.date, now)}</i> ${esc(words(x.m))}`),
    over > 0 && `${over} older ${over === 1 ? 'one is' : 'ones are'} not kept: send ${over === 1 ? 'it' : 'them'} again`,
    never.length && `Not sent: ${[...new Set(never)].join(', ')}, type ${never.length === 1 ? 'it' : 'them'} again`,
  ].filter(Boolean)
  ;(never = []), (over = 0)
  const topics = new Set(list.map(x => x.m.message_thread_id))
  return { text: lines.join('\n'), ...(n && { id: (id = randomBytes(4).toString('hex')) }), ...(topics.size === 1 && { topic: [...topics][0] }) }
}
// its button: them, oldest first, once; undefined: tapped already, a newer list since, a day over or Laki restarted
export function lateTake(which: string, now = Date.now()): TgMessage[] | undefined {
  if (!id || which !== id) return
  const got = list.filter(x => now - x.at < LATE_MS).map(x => x.m)
  lateDrop()
  return got.length ? got : undefined
}
// unpaired, someone else's chat, Telegram off, Drop
export const lateDrop = () => void ((list = []), (never = []), (over = 0), (id = ''), (told = true))
