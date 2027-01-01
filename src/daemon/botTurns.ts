// F45: a bot's turn recorder: what it saw before it decided. One file a turn, <data>/bots/<id>/turns/<its start>.jsonl
// (0600, its folder 0700), one JSON line an event: its trigger (where it came from, its words), each tool call (its
// name, its arguments and its result, masked, the first 8 KB), then its end (its answer, cost, time, error). Masked as
// they're written (share.ts redact); a write that fails is dropped, never the turn. Files past 7 days go as a turn
// starts, once a day a bot. Read-only to the window (botTurns, botTurn); the bot reads its own (laki_bot_read: its
// folder); laki backup takes them with its folder (dataBackup.ts' bots)
import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tools } from '../shared/tools.ts'
import type { BotSpendBy, BotTurnLine, BotTurnRow, TurnWhy } from '../shared/types.ts'
import { botDir, findBot } from './bots.ts'
import { redact } from './share.ts'

export type { TurnWhy }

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

export type TurnRec = { file?: string; call: (name: string, args: unknown, result: string) => void; end: (o: { quiet?: boolean /* its answer was Nothing new */; text?: string; cost?: number; error?: string; model?: string }) => void }
// a turn starts: its file and its first line; at: its start (its file's name)
export function turnRec(bot: string, at: number, trigger: { why?: TurnWhy; origin?: string; text: string }): TurnRec {
  sweep(bot, at)
  let wrote = false // a tool that changes something ran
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
  put({ kind: 'trigger', at, ...(trigger.why && { why: trigger.why }), ...(trigger.origin && { origin: trigger.origin }), text: cut(redact(trigger.text)) })
  return {
    get file() {
      return file
    },
    call: (name, args, result) => ((wrote ||= !reads(name, args)), put({ kind: 'call', at: Date.now(), name, args: cut(redact(JSON.stringify(args ?? {}))), result: cut(redact(result)) })),
    end: o => put({ kind: 'end', at: Date.now(), ms: Date.now() - at, ...(o.quiet && !wrote && { quiet: true as const }), ...(o.text !== undefined && { text: cut(redact(o.text)) }), ...(o.cost !== undefined && { cost: o.cost }), ...(o.model && { model: o.model }), ...(o.error && { error: cut(redact(o.error)) }) }),
  }
}

// A194: a call that only reads: Laki's read tools, a list or a look of another, a CLI's own readers. One nobody knows writes
const LOOKS = new Set(['list', 'read', 'get', 'show', 'status', 'keys'])
const READERS = new Set(['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'TodoWrite', 'ToolSearch'])
let does: Map<string, string> | undefined // Laki's tools, by what each does
const reads = (name: string, args: unknown) => READERS.has(name) || (d => d === 'read' || (d === 'write' && LOOKS.has(String((args as { op?: unknown } | undefined)?.op))))((does ??= new Map(tools(async () => undefined as never).map(t => [t.name, t.does]))).get(name))

// a record's first bytes and its last: its trigger's facts come before its words, its end line is its last one
const HEAD = 1 << 10
const TAIL = 64 << 10
const START = /^\{"kind":"trigger","at":\d+(?:,"why":"(\w+)")?(?:,"origin":"((?:[^"\\]|\\.)*)")?/
function ends(path: string): { why: TurnWhy; usd: number; quiet: boolean; size: number } {
  const fd = openSync(path, 'r')
  try {
    const { size } = fstatSync(fd)
    const part = (from: number, n: number) => (b => b.toString('utf8', 0, readSync(fd, b, 0, b.length, from)))(Buffer.alloc(Math.min(n, size)))
    const m = START.exec(part(0, HEAD))
    let e: Extract<BotTurnLine, { kind: 'end' }> | undefined
    try {
      const l = JSON.parse(part(Math.max(0, size - TAIL), TAIL).trimEnd().split('\n').at(-1)!) as BotTurnLine
      if (l.kind === 'end') e = l
    } catch {} // torn (a crash as it was written), or a turn at work: a turn with no cost
    return { why: (m?.[1] as TurnWhy | undefined) ?? whyOld(m?.[2]), usd: typeof e?.cost === 'number' ? e.cost : 0, quiet: e?.quiet === true, size }
  } finally {
    closeSync(fd)
  }
}
// one from before why was kept: by its origin, as Laki wrote it
const whyOld = (origin = ''): TurnWhy =>
  origin === 'you' || origin === 'your answers' || origin === 'Telegram' ? 'you' : origin === 'check-in' ? 'checkin' : origin === 'wake-up' ? 'wake' : ((/^(routine|event|another bot): /.exec(origin)?.[1] ?? 'other').replace('another bot', 'bot') as TurnWhy)
const seen = new Map<string, Map<string, ReturnType<typeof ends>>>() // bot → file → what it says, while its size is this
// A194: its own turns' spend of the last TURN_DAYS by why each ran (the window's, laki bot cost --by)
export function botSpendBy(p: { id?: unknown }): BotSpendBy {
  const id = idOf(p)
  const was = seen.get(id)
  const now = new Map<string, ReturnType<typeof ends>>()
  const by = new Map<TurnWhy, { why: TurnWhy; turns: number; usd: number }>()
  let [quiet, wakes] = [0, 0]
  let names: string[] = []
  try {
    names = readdirSync(dirOf(id)).filter(f => /^\d+\.jsonl$/.test(f) && Date.now() - Number(f.slice(0, -6)) <= TURN_DAYS * 86_400_000)
  } catch {} // none yet
  for (const f of names) {
    let x: ReturnType<typeof ends>
    try {
      const path = join(dirOf(id), f)
      const had = was?.get(f)
      x = had && statSync(path).size === had.size ? had : ends(path)
    } catch {
      continue // gone meanwhile
    }
    now.set(f, x)
    const row = by.get(x.why) ?? { why: x.why, turns: 0, usd: 0 }
    by.set(x.why, { ...row, turns: row.turns + 1, usd: row.usd + x.usd })
    if (x.why === 'wake' || x.why === 'checkin') wakes++, (quiet += x.quiet ? 1 : 0)
  }
  seen.set(id, now)
  return { days: TURN_DAYS, by: [...by.values()].sort((a, b) => b.usd - a.usd || b.turns - a.turns).map(r => ({ ...r, usd: Math.round(r.usd * 1e6) / 1e6 })), quiet, wakes }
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
