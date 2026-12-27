// A16: the models an agent's own CLI lists (accounts.ts agentModels): `agy models`, `grok models`, `opencode models`,
// `pi --list-models`. Pure: text in, AgentModel[] out (test/model-parse.test.ts). Colors and box lines dropped; a
// model's default mark ((default), (current), a leading * or ●) its def; what follows its id, its sub
import type { AgentModel } from './types.ts'

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g
const ID = /^[A-Za-z0-9][\w.:@/+-]*$/
const DEF = /[([]\s*(default|current)\s*[)\]]/i
export const plain = (s: string) => s.replace(ANSI, '').replace(/\r/g, '')
// a command's output as a terminal leaves it: no colors or window titles, a line written over (a progress bar) as it ended
export const printed = (s: string) => s.replace(ANSI, '').replace(/\r+(?=\n|$)/g, '').replace(/[^\n]*\r/g, '')
// an id, not a heading's word (Models, MODEL, Usage): a digit, a - . : / or all lowercase
const idLike = (w: string) => ID.test(w) && !/[.:]$/.test(w) && /[a-z]/i.test(w) && (/[\d\-.:/]/.test(w) || w === w.toLowerCase())

// a line per model, its id first: "gemini-3-pro  Fast and smart (default)", "* grok-4 — the newest", "│ x │ y │"
export function modelLines(out: string): AgentModel[] {
  const seen = new Map<string, AgentModel>()
  for (let l of plain(out).split('\n')) {
    l = l.replace(/[│┃|]/g, '  ').replace(/[─━┌┐└┘├┤┬┴┼╭╮╰╯]/g, '').trim()
    if (!l || l.endsWith(':')) continue // a heading: "Available models:"
    let def = DEF.test(l)
    const mark = /^([*●✓→>]|-|•)\s+/.exec(l)
    if (mark) (def ||= !['-', '•'].includes(mark[1])), (l = l.slice(mark[0].length))
    const [id, ...rest] = l.split(/\s+/)
    if (!id || !idLike(id) || seen.has(id)) continue
    const sub = rest.join(' ').replace(DEF, '').replace(/^[-—–:]\s*/, '').trim()
    seen.set(id, { id, name: id, ...(sub && { sub }), ...(def && { def: true }) })
  }
  return [...seen.values()]
}

// opencode models: provider/model a line ("opencode/beam-free"); --verbose's JSON between them skipped
export const opencodeLines = (out: string): AgentModel[] => [...new Set(plain(out).split('\n').map(l => l.trim()).filter(l => /^[^\s/{}"]+\/\S+$/.test(l)))].map(id => ({ id, name: id }))

// pi --list-models: a table under a heading row (provider, model, context, max-out, thinking, images): provider/model
// its id (pi's --model takes it), its context and thinking its sub; no heading row: a line each, as modelLines reads
export function piModels(out: string): AgentModel[] {
  const rows = plain(out).split('\n').map(l => l.trim()).filter(Boolean)
  const head = rows.findIndex(r => /^provider\s+model\b/i.test(r))
  if (head < 0) return modelLines(out)
  const cols = rows[head].toLowerCase().split(/\s+/)
  const seen = new Map<string, AgentModel>()
  for (const r of rows.slice(head + 1)) {
    const cells = r.split(/\s+/)
    if (cells.length < 2 || !idLike(cells[1])) continue
    const id = `${cells[0]}/${cells[1]}`
    const at = (c: string) => (cols.indexOf(c) >= 0 ? cells[cols.indexOf(c)] : undefined)
    const sub = [at('context') && `${at('context')} context`, at('thinking') === 'yes' && 'thinking'].filter(Boolean).join(' · ')
    if (!seen.has(id)) seen.set(id, { id, name: cells[1], ...(sub && { sub }) })
  }
  return [...seen.values()]
}

// claude's own list names its aliases only (opus, sonnet…: each the newest your version of it has), so a newer model has no
// row till the alias moves. The full names it leaves out: the ones used here (used), then the newest two of each family
// Laki knows (known: models.json's ids), newest first. Pure (test/model-names.test.ts)
const CLAUDE_ID = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?$/
export function claudeNames(said: AgentModel[], known: string[], used: AgentModel[]): AgentModel[] {
  const families = new Set(said.map(m => m.id))
  const at = known.flatMap(id => (m => (m && families.has(m[1]) ? [{ id, of: m[1], v: Number(m[2]) * 100 + Number(m[3] ?? 0), name: `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` }] : []))(CLAUDE_ID.exec(id))).sort((a, b) => b.v - a.v)
  const newest = [...families].flatMap(f => at.filter(x => x.of === f).slice(0, 2))
  const rows = [...used.map(m => ({ ...m, name: at.find(x => x.id === m.id)?.name ?? m.name })), ...newest.map(x => ({ id: x.id, name: x.name, sub: 'by its full name' }))]
  return [...said, ...rows.filter((m, i) => !families.has(m.id) && rows.findIndex(x => x.id === m.id) === i)]
}
