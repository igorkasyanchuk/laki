// A bot's Activity (Bots' Activity tab): what it did on a turn that was not the user's own message (a wake-up, a
// check-in, a routine, another bot's ask, Telegram below Control), one line each in <data>/bots/<id>/acts.jsonl (0600,
// the newest ACTS_MAX kept), newest first. The user's own word isn't logged: the chat has it. ai.ts botDid writes,
// botsView's actsToday counts (from memory, the file read once a bot); the folder goes to the Trash with the bot.
// S14: every laki_bot_http with a vault secret is one too (botVault.ts), the user's own turn's as well
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { BotAct, Tab } from '../shared/types.ts'
import { maskSecrets } from '../shared/secrets.ts'
import { writeAtomic } from '../shared/conn.ts'
import { changed, closeTab, log, state } from './core.ts'
import { dir } from './dir.ts'
import { hidden } from './phone.ts'
import { helperSpare } from './resources.ts'

const ACTS_MAX = 500
const PAGE = 100
const fileOf = (id: string) => join(dir, 'bots', id, 'acts.jsonl')
const dayOf = (t: number) => new Date(t).toDateString()
const today = new Map<string, { day: string; n: number }>() // bot id → its acts since local midnight

function read(id: string): BotAct[] {
  let text = ''
  try {
    text = readFileSync(fileOf(id), 'utf8')
  } catch {
    return []
  }
  return text.split('\n').flatMap(l => {
    try {
      return l ? [JSON.parse(l) as BotAct] : []
    } catch {
      return [] // a torn line (a crash mid-write): skipped
    }
  })
}
function count(id: string) {
  const day = dayOf(Date.now())
  const c = today.get(id)
  if (c?.day === day) return c
  const n = c ? 0 : read(id).filter(a => dayOf(a.at) === day).length // the file once; a new day: from 0
  return (today.set(id, { day, n }), today.get(id)!)
}
export const actsToday = (id: string) => count(id).n
export const botActsSince = (id: string, at: number) => read(id).some(a => a.at >= at) // R173

export function botAct(id: string, a: Omit<BotAct, 'at'>) {
  const row: BotAct = { at: Date.now(), ...a, label: maskSecrets(a.label.replace(/\s+/g, ' ').trim()).slice(0, 120) }
  const f = fileOf(id)
  const c = count(id) // today's from the file before this line goes in
  try {
    mkdirSync(dirname(f), { recursive: true, mode: 0o700 })
    appendFileSync(f, `${JSON.stringify(row)}\n`, { mode: 0o600 })
    c.n++ // written: counted
    const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean)
    if (lines.length > ACTS_MAX) writeAtomic(f, `${lines.slice(-ACTS_MAX).join('\n')}\n`) // ponytail: reads the file each act (500 lines), a count kept in memory if bots act often
  } catch (e) {
    log(`bot ${id}: its activity not written: ${(e as Error).message}`)
  }
  changed()
}

// A41: a helper a bot opened, closed without asking you: only one that's done and you never touched (helperSpare); kept as
// a tab you closed is, its row here with Reopen
export function helperClose(id: string, t: Tab, origin: string) {
  if (!helperSpare(t, id)) return false
  const ws = state.workspaces.find(w => w.id === t.workspace)
  closeTab(t.id, {})
  const c = ws?.closed?.[0]
  if (c) while (ws!.closed!.some(x => x !== c && x.at === c.at)) c.at++ // two in one millisecond: each its own
  botAct(id, { kind: 'tab', ...(ws && { ws: ws.id, project: ws.project }), label: t.name, origin, ...(c && { closed: c.at }) })
  return true
}

// S14: each secret's last use (a request that went, not one refused): when and to which host, Settings › Vault's line
export function vaultLast(id: string) {
  const out: Record<string, { at: number; host: string }> = {}
  for (const a of read(id)) if (a.kind === 'vault-http' && a.http && a.http.status !== 'refused') for (const n of a.http.names) out[n] = { at: a.at, host: a.http.host }
  return out
}
// a row Recording mode (a private project's) or a hidden workspace keeps off the page
const veiled = (a: BotAct) => (ws => hidden(ws) || (!!state.settings?.recording && !!state.projects.find(x => x.id === (a.project ?? ws?.project))?.private))(state.workspaces.find(w => w.id === a.ws))
// U12: a bot's acts since a time, oldest first (the digest's)
export const actsSince = (id: string, since: number) => read(id).filter(a => a.at >= since && !veiled(a))
// A93: what a row's write put in a file's place (botWork.ts botFileUndo)
export const botActFile = (id: string, at: number) => read(id).find(a => a.at === at && a.file)?.file
// Undo there while its copy and the file are (whether it changed since is looked at as you click)
const undoable = ({ file, ...a }: BotAct): BotAct => (file && existsSync(file.copy) && statSync(file.path, { throwIfNoEntry: false })?.isFile() ? { ...a, undo: true } : a)
// the Activity tab's page: newest first, PAGE at most, before a time; Recording mode drops a private project's rows
export function botActs(p: { id?: string; before?: number; limit?: number }) {
  const b = state.bots?.find(x => x.id === p.id)
  if (!b) throw new Error(`no bot ${String(p.id)}`)
  const limit = Math.min(PAGE, Math.max(1, Math.floor(Number(p.limit)) || PAGE))
  const before = Number(p.before) || Infinity
  const acts = read(b.id).filter(a => a.at < before && !veiled(a)).reverse()
  let n = limit
  while (n < acts.length && acts[n].at === acts[n - 1].at) n++ // the page ends between two times: the next asks for before it
  return { acts: acts.slice(0, n).map(undoable), more: acts.length > n }
}
