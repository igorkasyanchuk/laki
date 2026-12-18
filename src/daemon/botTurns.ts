// F45: a bot's turn recorder: what it saw before it decided. One file a turn, <data>/bots/<id>/turns/<its start>.jsonl
// (0600, its folder 0700), one JSON line an event: its trigger (where it came from, its words), each tool call (its
// name, its arguments and its result, masked, the first 8 KB), then its end (its answer, cost, time, error). Masked as
// they're written (share.ts redact); a write that fails is dropped, never the turn. Files past 7 days go as a turn
// starts, once a day a bot. Read-only to the window (botTurns, botTurn); the bot reads its own (laki_bot_read: its
// folder); laki backup takes them with its folder (dataBackup.ts' bots)
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { BotTurnLine, BotTurnRow } from '../shared/types.ts'
import { botDir, findBot } from './bots.ts'
import { redact } from './share.ts'

export const TURN_DAYS = 7
const MAX = 8 << 10
const LIST_MAX = 50
const dirOf = (bot: string) => join(botDir(bot), 'turns')
const cut = (s: string) => (s.length > MAX ? `${s.slice(0, MAX)}\n[cut: the first 8 KB of ${s.length >> 10} KB]` : s)
const swept = new Map<string, string>() // bot → the day its old files went

function sweep(bot: string, now: number) {
  const day = new Date(now).toDateString()
  if (swept.get(bot) === day) return
  swept.set(bot, day)
  try {
    for (const f of readdirSync(dirOf(bot))) if (/^\d+\.jsonl$/.test(f) && now - Number(f.slice(0, -6)) > TURN_DAYS * 86_400_000) rmSync(join(dirOf(bot), f), { force: true })
  } catch {} // none yet
}

export type TurnRec = { file?: string; call: (name: string, args: unknown, result: string) => void; end: (o: { text?: string; cost?: number; error?: string; model?: string }) => void }
// a turn starts: its file and its first line; at: its start (its file's name)
export function turnRec(bot: string, at: number, trigger: { origin?: string; text: string }): TurnRec {
  sweep(bot, at)
  let file: string | undefined = join(dirOf(bot), `${at}.jsonl`)
  const put = (line: BotTurnLine) => {
    if (!file) return
    try {
      mkdirSync(dirOf(bot), { recursive: true, mode: 0o700 })
      appendFileSync(file, `${JSON.stringify(line)}\n`, { mode: 0o600 })
    } catch {
      file = undefined // a full disk, its folder gone: the turn goes on, unrecorded
    }
  }
  put({ kind: 'trigger', at, ...(trigger.origin && { origin: trigger.origin }), text: cut(redact(trigger.text)) })
  return {
    get file() {
      return file
    },
    call: (name, args, result) => put({ kind: 'call', at: Date.now(), name, args: cut(redact(JSON.stringify(args ?? {}))), result: cut(redact(result)) }),
    end: o => put({ kind: 'end', at: Date.now(), ms: Date.now() - at, ...(o.text !== undefined && { text: cut(redact(o.text)) }), ...(o.cost !== undefined && { cost: o.cost }), ...(o.model && { model: o.model }), ...(o.error && { error: cut(redact(o.error)) }) }),
  }
}

function lines(bot: string, at: number): BotTurnLine[] {
  let text = ''
  try {
    text = readFileSync(join(dirOf(bot), `${at}.jsonl`), 'utf8')
  } catch {
    return []
  }
  return text.split('\n').flatMap(l => {
    try {
      return l ? [JSON.parse(l) as BotTurnLine] : []
    } catch {
      return [] // a torn line (a crash mid-write)
    }
  })
}
const idOf = (p: { id?: unknown }) => findBot(String(p.id ?? '')).id
// its turns, newest first (LIST_MAX): each one's start, trigger, calls, cost
export function botTurns(p: { id?: unknown }): { turns: BotTurnRow[] } {
  const id = idOf(p)
  let names: string[] = []
  try {
    names = readdirSync(dirOf(id)).filter(f => /^\d+\.jsonl$/.test(f))
  } catch {}
  const ats = names.map(f => Number(f.slice(0, -6))).sort((a, b) => b - a).slice(0, LIST_MAX)
  return {
    turns: ats.map(at => {
      const l = lines(id, at)
      const t = l.find(x => x.kind === 'trigger')
      const e = l.findLast(x => x.kind === 'end')
      return { at, text: (t?.text ?? '').slice(0, 140), ...(t?.origin && { origin: t.origin }), calls: l.filter(x => x.kind === 'call').length, ...(e?.cost !== undefined && { cost: e.cost }), ...(e?.error && { error: e.error.slice(0, 140) }), ...(!e && { open: true as const }) }
    }),
  }
}
// one turn, its lines (a read-only timeline) and its file's path (Ask about this turn)
export function botTurn(p: { id?: unknown; at?: unknown }) {
  const id = idOf(p)
  const at = Number(p.at)
  if (!Number.isSafeInteger(at) || at <= 0) throw new Error('at: a turn')
  const l = lines(id, at)
  if (!l.length) throw new Error('no such turn: it went after 7 days')
  return { path: join(dirOf(id), `${at}.jsonl`), lines: l }
}
