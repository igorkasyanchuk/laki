// A337: a bot's About, Instructions and Goal as they were before each change (they save as you click away): <bot>/texts.json
// (0600, in its folder: kept, brought back and gone with it; no agent reads it there), newest first, KEPT a field. bots.ts
// botSet writes them; the window's History reads them, and puts one back like a change of yours
import { join } from 'node:path'
import { BOT_TEXTS, type BotText, type BotTextWas } from '../shared/types.ts'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { dir } from './dir.ts'
import { log } from './core.ts'

const KEPT = 10
const fileOf = (id: string) => join(dir, 'bots', id, 'texts.json')
type Row = BotTextWas & { field: BotText }
const rowsOf = (id: string): Row[] => (l => (Array.isArray(l) ? l.filter(r => r && typeof r.text === 'string' && typeof r.at === 'number' && BOT_TEXTS.includes(r.field)) : []))(readJson<Row[]>(fileOf(id)))
type Texts = { id: string } & Partial<Record<BotText, string>>
// was, next: the bot before and after a change that passed; a text that was empty is none to go back to. A write that fails
// is logged: the change goes on
export function textsKeep(was: Texts, next: Texts) {
  const gone = BOT_TEXTS.filter(f => was[f] && was[f] !== next[f])
  if (!gone.length) return
  try {
    const rows = rowsOf(was.id)
    const at = Math.max(Date.now(), (rows[0]?.at ?? 0) + 1)
    const all = [...gone.map(field => ({ field, text: was[field]!, at })), ...rows]
    writeAtomic(fileOf(was.id), JSON.stringify(BOT_TEXTS.flatMap(f => all.filter(r => r.field === f).slice(0, KEPT)).sort((a, b) => b.at - a.at)), 0o600)
  } catch (e) {
    log(`bot ${was.id}: its text as it was isn't kept: ${(e as Error).message}`)
  }
}
export function textsOf(id: string, field: unknown): BotTextWas[] {
  if (!BOT_TEXTS.includes(field as BotText)) throw new Error(`field: ${BOT_TEXTS.join(', ')}`)
  return rowsOf(id).filter(r => r.field === field).map(({ text, at }) => ({ text, at }))
}
