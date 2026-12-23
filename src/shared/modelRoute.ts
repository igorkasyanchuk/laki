// A19: which agent, model and effort for a bot's subtask (botBatch.ts botPlan: each map step's recommendation on its
// card, the user's to change). Pure: the task's size and kind, the profiles on this Mac with the models their agents
// said they have (accounts.ts modelsKnown; none: the agent's default, never a model id written here), each agent's
// busiest plan window (laki_limits) and the project's Usage › Models (scoresOf). An agent at HOT % or more goes to the
// back while another has room; then the higher first-try share (3 checks or more; fewer: an even 50%); then the order
// given (the bot's own profile first). A small or docs task: the cheaper a merge of those within CLOSE of the best share
import { median, type ModelScore } from './scores.ts'

export type RouteTask = { size: 'S' | 'M' | 'L'; kind: 'research' | 'code' | 'review' | 'docs' }
export type RouteAgent = { preset: string; agent: string; models?: string[]; efforts?: string[] }
export type RouteCtx = { agents: RouteAgent[]; used?: Record<string, number>; scores?: ModelScore[] }
export type Route = { preset: string; agent: string; model?: string; effort?: string; reason: string }

export const HOT = 85
const PRIOR = 0.5 // first-try share with too few checks to say
const MIN_RUNS = 3
const CLOSE = 0.0501 // first-try shares this near are the same (5%, and a float's crumb)
// a model's tier by its name's words: small (quick, cheap), big (the strongest), else mid. Whole words: gemini isn't mini
export const tier = (m: string) => (/\b(?:haiku|mini|nano|flash|lite|fast)\b/i.test(m) ? 0 : /opus|fable|\b(?:pro|max|ultra|o3)\b|\bgrok-(?:[4-9]|1\d)(?!\d)|\bgpt-(?:[5-9]|1\d)(?!\d)/i.test(m) ? 2 : 1)
const WANT: Record<RouteTask['size'], number[]> = { S: [0, 1, 2], M: [1, 2, 0], L: [2, 1, 0] }
const EFFORT: Record<RouteTask['size'], string> = { S: 'low', M: 'medium', L: 'high' }
const NAMES: Record<string, string> = { claude: 'Claude', codex: 'Codex', grok: 'Grok', gemini: 'Antigravity', cursor: 'Cursor' }

// a short prompt's hard parts: each cue makes it M at least; two, or one over many files, L
const HARD = [
  /\barchitect/i,
  /\b(?:security|vulnerab\w*|exploit\w*|threat model)\b/i,
  /\b(?:concurren\w*|races?|deadlocks?|thread[- ]?saf\w*)\b/i,
  /\bmigrat(?:e|es|ed|ing|ions?)\b/i,
]
const MANY = 'files|routes|modules|packages|services|components|screens|pages|endpoints|handlers|call sites'
const BROAD = new RegExp(`\\b(?:across|throughout|every|all)\\b[^.\\n]{0,40}\\b(?:${MANY}|file|codebase|repo)\\b|\\b\\d{2,} (?:\\w+ )?(?:${MANY})\\b|\\b(?:multi-?file|cross-cutting|(?:codebase|repo)-wide)\\b`, 'i')
const REWORK = /\b(?:refactor|rewrit|redesign|restructur)/i // hard only over many files
const TYPO = /\b(?:typos?|misspell\w*|spelling|whitespace|wording|copy (?:edits?|changes?|tweaks?))\b/i // small wherever it is
const FORMAT = /\b(?:(?:re)?format(?:ting)?|lint(?:ing)?|prettier|copy)\b/i

// a task's size and kind from its words, when the plan didn't say
export function taskOf(prompt: string, said: Partial<RouteTask> = {}): RouteTask {
  const n = prompt.length
  const kind = said.kind ?? (/\b(review|audit|check)\b/i.test(prompt) ? 'review' : /\b(research|find out|compare|investigate|look into)\b/i.test(prompt) ? 'research' : /\b(docs?|readme|document|changelog)\b/i.test(prompt) ? 'docs' : 'code')
  const broad = BROAD.test(prompt)
  const hard = HARD.filter(re => re.test(prompt)).length + (broad && REWORK.test(prompt) ? 1 : 0)
  const small = n < 400 && (TYPO.test(prompt) || (FORMAT.test(prompt) && !hard) || (kind === 'docs' && !broad))
  const size = said.size ?? (small ? 'S' : n >= 2000 || hard > 1 || (hard && broad) ? 'L' : n >= 400 || hard || broad ? 'M' : 'S')
  return { size, kind }
}

// an agent's first-try share in this project's scores, PRIOR with fewer than MIN_RUNS checks
function firstOf(agent: string, scores: ModelScore[] = []) {
  const rows = scores.filter(s => s.agent === agent && s.first !== undefined)
  const runs = rows.reduce((n, s) => n + s.runs, 0)
  return runs >= MIN_RUNS ? rows.reduce((n, s) => n + (s.first ?? 0) * s.runs, 0) / runs : undefined
}

export function recommendModel(task: RouteTask, ctx: RouteCtx): Route | undefined {
  const all = ctx.agents
  if (!all.length) return undefined
  const used = (a: RouteAgent) => ctx.used?.[a.agent] ?? 0
  const hot = (a: RouteAgent) => used(a) >= HOT
  const room = all.filter(a => !hot(a))
  const pool = room.length ? room : all
  const first = (a: RouteAgent) => firstOf(a.agent, ctx.scores) ?? PRIOR
  // its model: the tier the size wants, the first said of it; none said: its default
  const modelOf = (a: RouteAgent) => WANT[task.size].map(t => a.models?.find(m => tier(m) === t)).find(Boolean)
  // what a merge cost it here: that model's, else its models' median
  const costOf = (a: RouteAgent) => {
    const rows = (ctx.scores ?? []).filter(s => s.agent === a.agent && s.cost !== undefined)
    return rows.find(s => s.model === modelOf(a))?.cost ?? median(rows.map(s => s.cost!))
  }
  const best = [...pool].sort((a, b) => first(b) - first(a) || all.indexOf(a) - all.indexOf(b))[0]
  const was = costOf(best)
  const bar = firstOf(best.agent, ctx.scores)
  const near = (a: RouteAgent) => {
    const f = firstOf(a.agent, ctx.scores)
    return f !== undefined && bar !== undefined && bar - f <= CLOSE
  }
  const cheap = was !== undefined && (task.size === 'S' || task.kind === 'docs') ? pool.filter(a => near(a) && costOf(a) !== undefined) : []
  const pick = cheap.reduce((x, a) => (costOf(a)! < costOf(x)! ? a : x), best)
  const model = modelOf(pick)
  // its effort: by size, a size up for a small change to code or a review; one it takes (its models' said, else the size's)
  const want = task.size === 'S' && (task.kind === 'code' || task.kind === 'review') ? 'medium' : EFFORT[task.size]
  const effort = !pick.efforts ? want : pick.efforts.includes(want) ? want : undefined
  const shown = `${model ?? 'default'}${effort ? `/${effort}` : ''}`
  const skipped = all.filter(a => hot(a) && a !== pick && all.indexOf(a) < all.indexOf(pick)).sort((a, b) => used(b) - used(a))[0]
  const f = firstOf(pick.agent, ctx.scores)
  const why = [pick !== best && `$${costOf(pick)!.toFixed(2)} a merge, not $${was!.toFixed(2)}`, !skipped && f !== undefined && pick !== all[0] && `${Math.round(f * 100)}% first try`].filter(Boolean).join(', ')
  const head = skipped ? `${NAMES[skipped.agent] ?? skipped.agent} at ${Math.round(used(skipped))}%` : `${task.size}-sized ${task.kind}`
  const reason = `${head} → ${pick.preset}: ${shown}${why && ` (${why})`}`
  return { preset: pick.preset, agent: pick.agent, ...(model && { model }), ...(effort && { effort }), reason }
}
