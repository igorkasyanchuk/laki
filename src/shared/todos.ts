// The agent's plan, live: its own to-do list as its tools write it, on its tab and row. Claude's TodoWrite (the whole
// list each time) or, in newer versions, TaskCreate and TaskUpdate (a task at a time), from its hooks' tool payloads;
// codex's update_plan (the whole list) from its transcript (share.ts meterOf). stale: from an earlier turn (a prompt
// came since and it wrote none)

export type PlanItem = { id?: string; text: string; state: 'todo' | 'now' | 'done' | 'skip' /* F46: laki_progress's, left out */ }
export type TabPlan = { items: PlanItem[]; stale?: boolean }

const STATE: Record<string, PlanItem['state']> = { pending: 'todo', in_progress: 'now', completed: 'done' }
const words = (s: unknown) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, 200) : '')
const MAX = 50
type Todo = { content?: unknown; activeForm?: unknown; step?: unknown; status?: string } // an item of a list tool's input

// what a tool call makes of the list (undefined: not a list tool, or nothing to change); claude's TaskCreate gets its id
// from its result, so it counts after it ran (PostToolUse), the others before (PreToolUse: the list as it goes)
export function planFrom(was: TabPlan | undefined, o: { tool: string; input?: unknown; result?: unknown; post: boolean }): TabPlan | undefined {
  const inp = (o.input && typeof o.input === 'object' ? o.input : {}) as { todos?: unknown; plan?: unknown; subject?: unknown; taskId?: unknown; status?: unknown }
  const fresh = !was || was.stale ? [] : was.items
  if (o.tool === 'TodoWrite' && !o.post && Array.isArray(inp.todos))
    return { items: inp.todos.slice(0, MAX).map((t?: Todo) => ({ text: words(t?.content) || words(t?.activeForm), state: STATE[String(t?.status)] ?? 'todo' })).filter((t: PlanItem) => t.text) }
  if (o.tool === 'update_plan' && Array.isArray(inp.plan))
    return { items: inp.plan.slice(0, MAX).map((t?: Todo) => ({ text: words(t?.step), state: STATE[String(t?.status)] ?? 'todo' })).filter((t: PlanItem) => t.text) }
  if (o.tool === 'TaskCreate' && o.post && words(inp.subject)) {
    const r = typeof o.result === 'string' ? o.result : JSON.stringify(o.result ?? '')
    const id = String((o.result as { task?: { id?: unknown }; id?: unknown } | undefined)?.task?.id ?? (o.result as { id?: unknown } | undefined)?.id ?? /#(\d+)|"id"\s*:\s*"?(\w+)/.exec(r)?.slice(1).find(Boolean) ?? fresh.length + 1)
    return { items: [...fresh.filter(t => t.id !== id), { id, text: words(inp.subject), state: 'todo' as const }].slice(-MAX) }
  }
  if (o.tool === 'TaskUpdate' && !o.post && inp.taskId !== undefined && was) {
    const id = String(inp.taskId)
    if (!was.items.some(t => t.id === id)) return
    if (inp.status === 'deleted') return { items: was.items.filter(t => t.id !== id) }
    return { items: was.items.map(t => (t.id === id ? { ...t, ...(STATE[String(inp.status)] && { state: STATE[String(inp.status)] }), ...(words(inp.subject) && { text: words(inp.subject) }) } : t)) }
  }
}

// "3/5", how many are done of how many
export const planCount = (p: TabPlan) => `${p.items.filter(t => t.state === 'done').length}/${p.items.length}`
// the step under way (else the next to do)
export const planNow = (p: TabPlan) => (p.items.find(t => t.state === 'now') ?? p.items.find(t => t.state === 'todo'))?.text
// U79: a plan in a line (a tab's tooltip): how many done, then the step under way, else the first to do
export const planTip = (p: TabPlan) => `Plan: ${p.items.filter(x => x.state === 'done').length}/${p.items.length} done${(n => (n ? ` · ${n}` : ''))(planNow(p))}`
// its done and total while it's this turn's (the bubble's ring, Watch's): none for no plan or an earlier turn's
export const planPair = (p?: TabPlan): [number, number] | undefined => (p?.items.length && !p.stale ? [p.items.filter(t => t.state === 'done').length, p.items.length] : undefined)
export const planDone = (p: TabPlan) => p.items.length > 0 && p.items.every(t => t.state === 'done' || t.state === 'skip')
// F46: an agent's plan as steps, whichever agent (laki_progress steps, laki progress --step state:title): 12 at most, a title 60
// characters; its done share (a skipped one counts as done) when no pct is given
const STEP: Record<string, PlanItem['state']> = { done: 'done', active: 'now', todo: 'todo', skip: 'skip' }
export const STEPS_MAX = 12
export function stepsPlan(steps: unknown): TabPlan | undefined {
  if (steps === undefined) return
  if (!Array.isArray(steps) || !steps.length || steps.length > STEPS_MAX) throw new Error(`steps: 1 to ${STEPS_MAX}, each { title, state: done, active, todo or skip }`)
  return {
    items: steps.map((x: { title?: unknown; state?: unknown } | string, i) => {
      const o = typeof x === 'string' ? (m => (m && STEP[m[1]] ? { state: m[1], title: m[2] } : { state: 'todo', title: x }))(/^(\w+):\s*(.*)$/.exec(x)) : x
      const text = words(o?.title).slice(0, 60)
      if (!text || !STEP[String(o?.state)]) throw new Error(`step ${i + 1}: a title and a state (done, active, todo or skip)`)
      return { text, state: STEP[String(o.state)] }
    }),
  }
}
export const stepsPct = (p: TabPlan) => Math.round((100 * p.items.filter(t => t.state === 'done' || t.state === 'skip').length) / p.items.length)

// ---------- the nudge (daemon/nudge.ts): an agent that ends its turn with items still open
export const openTodos = (p: TabPlan) => p.items.filter(t => t.state !== 'done' && t.state !== 'skip')
// an item that says what it waits on: waits on CI, until #123 merges, blocked by the review, needs your choice
const WAITS = /\b(?:wait(?:s|ing)?|pending)\s+(?:on|for|until|till|your|review|approval|ci)\b|\bblocked\s+(?:on|by|until)\b|\b(?:until|once|after)\b.{1,60}\b(?:merge[sd]?|lands?|landed|pass(?:es|ed)?|green|approve[sd]?|approval|deploy(?:s|ed)?|reviewed|answer(?:s|ed)?)\b|\bneeds?\s+(?:your|the user|approval)\b|\byour\s+(?:call|choice|decision|approval|go-ahead)\b/i
export const planWaits = (p: TabPlan) => openTodos(p).some(t => WAITS.test(t.text))
// its answer's end asks you, or says it waits: what's open is yours to decide
const ASKS = /\?\s*(?:[)*_`"'”’]*\s*)$|\?(?=\s)|\blet me know\b|\btell me\b|\bup to you\b|\bonce you\b|\bif you(?:'d| would)? (?:like|want|prefer)\b|\bwant me to\b/im
export const asksYou = (last: string) => (end => ASKS.test(end) || WAITS.test(end))(last.trim().split(/\n\s*\n/).slice(-2).join('\n').slice(-800))
// its line, marked so the Reader draws it as Laki's, not yours
export const NUDGE_MARK = 'To-dos (Laki): '
export function nudgeText(p: TabPlan) {
  const open = openTodos(p)
  const named = open.slice(0, 5).map(t => t.text.replace(/[.;\s]+$/, '').slice(0, 120))
  return `${NUDGE_MARK}you stopped with ${open.length} of ${p.items.length} to-dos open: ${named.join('; ')}${open.length > 5 ? `; and ${open.length - 5} more` : ''}. Finish them, or say what each one waits on.`
}
// the Reader's row for one: 2 of 5 to-dos open
export const nudgeSaid = (text: string) => (text.trimStart().startsWith(NUDGE_MARK) ? (/\d+ of \d+ to-dos open/.exec(text)?.[0] ?? 'to-dos open') : undefined)
