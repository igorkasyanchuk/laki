// A192: a bot's closed thread past THREADS_KEPT (bots.ts newThread) is never deleted by itself: its chat goes whole (what
// it dropped past 600 lines too: chatKeep.ts) to <bot>/chats/threads/<when it closed>-<thread>.json, with its title, its
// workspaces and PRs and its task's facts (mailbox.ts), among the bot's Previous chats: listed, read, searched. Only then
// do its own file and its row go; one that can't be written stays a thread.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { move, readJson, writeAtomic } from '../shared/conn.ts'
import { type AiMsg, type Bot, type BotThread, wsShown } from '../shared/types.ts'
import { aiForget, aiWake } from './ai.ts'
import { trashRoot } from './archive.ts'
import { botChat, botChatFile, botDir } from './bots.ts'
import { chatIn } from './chatKeep.ts'
import { log, prOf, state } from './core.ts'
import { taskDrop, taskFacts } from './mailbox.ts'

export const OLDER_RE = /^threads\/[\dTZ-]{10,40}-(t\d+)\.json$/
// ponytail: a bot's older ones by size alone, looked at as one is added; a limit of your own if 200 MB is ever too few
const BYTES = 200 << 20
const olderDir = (id: string) => join(botDir(id), 'chats', 'threads')
// the newest first, as botChats names them
export function olderNames(id: string) {
  const d = olderDir(id)
  return (existsSync(d) ? readdirSync(d) : []).map(n => `threads/${n}`).filter(n => OLDER_RE.test(n)).sort().reverse()
}
const counts = new Map<string, number>() // the view's, asked for often
export const olderCount = (id: string) => counts.get(id) ?? (n => (counts.set(id, n), n))(olderNames(id).length)
export const olderOf = (id: string, thread: string) => olderNames(id).find(n => OLDER_RE.exec(n)![1] === thread)
const toTrash = (id: string, name: string) => {
  const to = join(trashRoot(), `bot-chat-${Date.now()}`)
  mkdirSync(to, { recursive: true, mode: 0o700 })
  move(join(botDir(id), 'chats', name), join(to, name.slice(8)))
}
export function olderRm(id: string, name: string) {
  toTrash(id, name)
  counts.delete(id)
}
// whether it's kept: its row may go
export function threadOlder(b: Bot, t: BotThread): boolean {
  const file = botChatFile(b.id, t.id)
  const saved = readJson<{ earlier?: { name?: string } }>(file)
  const rest = /^[\dTZ-]{10,40}\.json$/.test(saved?.earlier?.name ?? '') ? join(botDir(b.id), 'chats', saved!.earlier!.name!) : undefined // A138's
  if (aiWake.busy(botChat(b.id, t.id))) return false // closed while it answers: the next time
  try {
    if (!saved && existsSync(file)) throw new Error("its chat can't be read")
    const chat: AiMsg[] = [...(rest ? chatIn(rest) : []), ...aiWake.msgs(botChat(b.id, t.id))]
    const ws = state.workspaces.filter(w => w.fromBot?.id === b.id && w.fromBot.thread === t.id).map(w => ({ id: w.id, name: wsShown(w), ...(n => n && { pr: n })(prOf(w.id)?.number) }))
    mkdirSync(olderDir(b.id), { recursive: true, mode: 0o700 })
    const { id: _, n: _n, ...row } = t
    if (chat.length) writeAtomic(join(olderDir(b.id), `${new Date(t.archived ?? t.at).toISOString().replace(/[:.]/g, '-')}-${t.id}.json`), JSON.stringify({ thread: t.id, ...row, ws, facts: taskFacts(b.id, t.id), chat }), 0o600)
  } catch (e) {
    log(`bot ${b.name}: the closed thread “${t.title}” stays a thread: ${(e as Error).message}`)
    return false
  }
  counts.delete(b.id)
  aiForget(botChat(b.id, t.id)) // nothing writes its file back
  rmSync(file, { force: true }), rest && rmSync(rest, { force: true })
  taskDrop(b.id, t.id)
  let left = BYTES
  for (const name of olderNames(b.id)) if ((left -= statSync(join(botDir(b.id), 'chats', name), { throwIfNoEntry: false })?.size ?? 0) < 0) olderRm(b.id, name)
  return true
}
