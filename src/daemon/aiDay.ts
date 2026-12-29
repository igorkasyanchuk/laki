// A333: today's dollars of Laki's own model calls (the call log's: ai.ts logCall), beside the agents' (meters.ts todayView,
// which leaves those chats out: usageSkip), by who made them. The daily cap counts both (cap.ts daySpent). Each call is
// added as it's logged; at the start today's lines of the log are read once: the ones of a daemon before this one, so
// none is counted twice. A plan's calls at their API price, as the agents' transcripts; a server of your own costs nothing
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { now } from '../shared/clock.ts'
import { type AiCall, aiFromOf, type DayParts } from '../shared/types.ts'
import { codexCost, costOf } from '../shared/prices.ts'
import { dir } from './dir.ts'
import { dayOf } from './share.ts'

export const callsPath = join(dir, 'ai-calls.jsonl')
export type AiParts = Omit<DayParts, 'agents'>
const born = Date.now()
const none = (): AiParts => ({ bots: 0, ai: 0, workflows: 0, checks: 0 })
let day = ''
let sum = none()
let guess = false
let reading: Promise<void> | undefined
let read = false
let taken: { usd: number; bot?: string; guess?: true }[] = [] // since the burn cap last took them (cap.ts burnTick)
export const aiDayHooks: { added?: () => void } = {}

const usdOf = (c: AiCall) => c.cost ?? (c.backend === 'codex' ? codexCost(c, 0, 0).cost : c.plan || c.backend === 'cursor' ? costOf(c.model, { in: Math.max(0, c.in - (c.cachedIn ?? 0)), rd: c.cachedIn ?? 0, out: c.out }) : 0) ?? 0
const partOf = (c: AiCall): keyof AiParts => (f => (c.bot || f === 'bots' ? 'bots' : f === 'workflows' ? 'workflows' : f === 'check' ? 'checks' : 'ai'))(aiFromOf(c))
function add(c: AiCall): number {
  const today = dayOf(now())
  if (day !== today) (day = today), (sum = none()), (guess = false)
  const usd = Number(usdOf(c)) || 0
  sum[partOf(c)] += usd
  if (usd && (c.est || c.cost === undefined)) guess = true
  return usd
}
export function aiDayAdd(c: AiCall) {
  const usd = add(c)
  if (usd > 0) taken.push({ usd, ...(c.bot && { bot: c.bot }), ...((c.est || c.cost === undefined) && { guess: true as const }) }), aiDayHooks.added?.()
}
export const aiTaken = () => taken.splice(0)
async function readLog() {
  const text = (await Promise.all([`${callsPath}.1`, callsPath].map(f => readFile(f, 'utf8').catch(() => '')))).join('\n') // off the event loop
  const today = dayOf(now())
  for (const l of text.split('\n')) {
    const at = Number(/^\{"at":(\d+)/.exec(l)?.[1] ?? NaN) // the call's start, first in its line: an older day's isn't parsed
    if (!(at < born) || dayOf(at) !== today) continue
    try {
      add(JSON.parse(l) as AiCall)
    } catch {} // a line cut short
  }
}
// undefined: the log isn't read yet, so the day's sum isn't known (nothing is let go on it)
export function aiDay(): { parts: AiParts; guess: boolean } | undefined {
  reading ??= readLog().finally(() => (read = true))
  if (!read) return
  return day === dayOf(now()) ? { parts: sum, guess } : { parts: none(), guess: false }
}
