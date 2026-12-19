// F47: an agent's notes on its own diff's lines (laki_review_note: why it did it, a risk, a question), shown in the
// Review tab under the line, a Reply going back to it. <data>/agent-notes/<ws>.json (0600; review-notes/ is the user's own comments), REVIEW_NOTES_MAX a
// workspace, the newest kept; each with the line's surroundings hashed (its 7 lines in the file as it is): a note whose
// lines changed since is stale (the Review tab folds it). Only an agent in that workspace adds one (agentCaller); the
// window reads them, hides one (Got it). annotAt moves as they change, so the Review tab reads them again
// ponytail: the 7 lines around it, not its hunk: an edit next to it marks it stale too
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { isAbsolute, join, normalize, relative, sep } from 'node:path'
import type { AgentNote } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { agentCaller, agentTab, annotAt, changed, state, within } from './core.ts'
import { dir } from './dir.ts'

export const REVIEW_NOTES_MAX = 50
const KINDS = ['why', 'risk', 'question'] as const
const fileOf = (ws: string) => join(dir, 'agent-notes', `${ws.replace(/[^\w-]/g, '_')}.json`)
function read(ws: string): AgentNote[] {
  try {
    const l = JSON.parse(readFileSync(fileOf(ws), 'utf8'))
    return Array.isArray(l) ? l : []
  } catch {
    return [] // none yet, or torn: none
  }
}
const write = (ws: string, l: AgentNote[]) => (mkdirSync(join(dir, 'agent-notes'), { recursive: true, mode: 0o700 }), writeAtomic(fileOf(ws), JSON.stringify(l), 0o600), annotAt.set(ws, Date.now()), changed())
// its line and the 3 on each side, as the file is now: '' when the file or the line is gone
function hashAt(root: string, path: string, line: number) {
  try {
    const lines = readFileSync(join(root, path), 'utf8').split('\n')
    if (line > lines.length) return ''
    return createHash('sha256').update(lines.slice(Math.max(0, line - 4), line + 3).join('\n')).digest('hex').slice(0, 16)
  } catch {
    return ''
  }
}
const wsOf = (id: unknown) => state.workspaces.find(w => w.id === id) ?? (() => { throw new Error(`no workspace ${String(id)}`) })()

// laki_review_note: an agent's, on a line of its own workspace's files
export function reviewNote(p: { from?: unknown; path?: unknown; line?: unknown; text?: unknown; kind?: unknown }) {
  const ws = agentCaller(p.from)
  if (!ws) throw new Error("only an agent adds a review note, on its own workspace's diff (from its tab)")
  const w = wsOf(ws)
  const raw = String(p.path ?? '').trim()
  const rel = (isAbsolute(raw) ? relative(w.path, raw) : normalize(raw)).split(sep).join('/')
  if (!rel || rel === '.' || rel.startsWith('../') || isAbsolute(rel) || !within(w.path, join(w.path, rel))) throw new Error(`${raw || 'path'}: a file in your workspace`)
  const line = Number(p.line)
  const text = typeof p.text === 'string' ? p.text.trim().slice(0, 400) : ''
  const kind = KINDS.includes(p.kind as never) ? (p.kind as AgentNote['kind']) : 'why'
  if (!Number.isInteger(line) || line < 1) throw new Error('line: its line number in the file now, from 1')
  if (!text) throw new Error('text: what to say about it (400 characters at most)')
  const hash = hashAt(w.path, rel, line)
  if (!hash) throw new Error(`${rel}:${line}: no such line in your workspace`)
  const tab = agentTab(p.from)
  const note: AgentNote = { id: randomBytes(5).toString('hex'), path: rel, line, text, kind, hash, at: Date.now(), ...(tab && { tab: tab.id, agent: tab.name }) }
  write(ws, [...read(ws).filter(n => !(n.path === rel && n.line === line && n.text === text)), note].slice(-REVIEW_NOTES_MAX))
  return { ok: true, id: note.id, notes: read(ws).length }
}
// the Review tab's: each with stale when its lines changed since (hidden ones left out)
export function reviewAgentNotes(p: { ws?: unknown }) {
  const w = wsOf(p.ws)
  return { notes: read(w.id).filter(n => !n.hidden).map(n => ({ ...n, ...(hashAt(w.path, n.path, n.line) !== n.hash && { stale: true as const }) })) }
}
// Got it: out of the Review tab
export function reviewNoteHide(p: { ws?: unknown; id?: unknown }) {
  const w = wsOf(p.ws)
  const l = read(w.id)
  const n = l.find(x => x.id === p.id)
  if (!n) throw new Error('no such note')
  n.hidden = true
  write(w.id, l)
  return { ok: true }
}
// a workspace deleted: its notes go
export const reviewNotesDrop = (ws: string) => rmSync(fileOf(ws), { force: true })
