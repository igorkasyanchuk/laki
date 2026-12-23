// W5: Tidy memory (a bot's routine, off until you turn it on): its learned lines (auto) deduplicated and pruned by one
// tool-free AI call; the plan a card in its chat, applied at your Yes. Pure: the plan is checked whole: a line it doesn't
// have, one of yours (not auto), a merged line past MEMORY_AUTO_LEN or a line in two places refuses all of it
import { MEMORY_AUTO_LEN, type Memory, type TidyPlan } from './types.ts'

export const TIDY_ACTION = 'tidy-memory' // a bot routine's action (schedule.ts): this, not a turn of its chat
const ids = (v: unknown) => Array.isArray(v) && v.every(x => typeof x === 'string' && x) ? (v as string[]) : undefined

// the model's plan as given, checked against the memory now: the plan as kept, else an error saying why
export function validateTidyPlan(memory: Memory[], plan: unknown): TidyPlan {
  const o = (plan && typeof plan === 'object' && !Array.isArray(plan) ? plan : undefined) as { merge?: unknown; drop?: unknown } | undefined
  const drop = ids(o?.drop ?? [])
  const merge = Array.isArray(o?.merge ?? []) ? ((o?.merge ?? []) as unknown[]) : undefined
  if (!o || !drop || !merge) throw new Error('not a plan: { merge: [[ids], text][], drop: [ids] }')
  const by = new Map(memory.map(m => [m.id, m]))
  const seen = new Set<string>()
  const touch = (id: string) => {
    const m = by.get(id)
    if (!m) throw new Error(`no line ${id} in its memory`)
    if (!m.auto) throw new Error(`line ${id} is yours: Tidy memory never changes your lines`)
    if (m.chat) throw new Error(`line ${id} sums up an earlier chat: Tidy memory leaves those`)
    if (seen.has(id)) throw new Error(`line ${id} is in the plan twice`)
    seen.add(id)
  }
  const merged: [string[], string][] = merge.map(x => {
    const [from, text] = Array.isArray(x) ? x : []
    const f = ids(from)
    const t = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
    if (!f || f.length < 2 || !t) throw new Error('a merge: two lines or more, and the line they become')
    if (t.length > MEMORY_AUTO_LEN) throw new Error(`a merged line of ${MEMORY_AUTO_LEN} characters at most (this one's ${t.length})`)
    f.forEach(touch)
    return [f, t]
  })
  drop.forEach(touch)
  return { merge: merged, drop }
}

// the plan applied as one change: dropped lines out, each merge's lines out and its new line where its first was (its
// text before: theirs, as an edit keeps it)
export function applyTidyPlan(memory: Memory[], plan: TidyPlan, o: { now: number; id: () => string; by?: string }): Memory[] {
  const p = validateTidyPlan(memory, plan)
  const firstOf = new Map(p.merge.map(([f, text]) => [f[0], { f, text }]))
  const gone = new Set([...p.drop, ...p.merge.flatMap(([f]) => f)])
  return memory.flatMap(m => {
    const mg = firstOf.get(m.id)
    if (mg) return [{ id: o.id(), text: mg.text, at: o.now, auto: true as const, ...(o.by && { by: o.by }), was: mg.f.map(id => memory.find(x => x.id === id)!.text).join('\n') }]
    return gone.has(m.id) ? [] : [m]
  })
}
