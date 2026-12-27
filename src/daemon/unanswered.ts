// Needs you › Unanswered: a question an agent asked (a menu on its screen with a question over it: claude's
// AskUserQuestion, another agent's menu; not a tool's permission prompt, a plan to approve or a secret) that it moved past before you answered (it went on working or
// ended its turn, and no key or answer of yours came meanwhile: an Esc of yours is one) is kept, for a project whose
// settings say so (Project.unanswered: the days kept; unset: off; the card's default 14). A late answer goes to that
// agent as a message ("Earlier you asked: … My answer: …", queued while it works, as a reply is); the same question
// moved past again replaces the older one, and one asked again on screen drops it (Needs you has it live); Dismiss; its
// workspace archived or gone, its project's setting off, or past its days: gone. state.unanswered, the view's as is
import { randomBytes } from 'node:crypto'
import { secretHolds } from '../shared/ask.ts'
import type { Unanswered } from '../shared/types.ts'
import { changed, findProject, log, rt, save, send, sessions, state, touched } from './core.ts'

const MAX = 200
const DAY = 86400e3
const live = new Map<string, { q: string; options: string[]; at: number; heard?: boolean }>() // a tab's question on screen now
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase()
const projectOf = (ws: string) => (w => w && state.projects.find(p => p.id === w.project))(state.workspaces.find(w => w.id === ws))

// main.ts' input and answer: a key or an answer of yours while it asks
export function unansweredHeard(tab: unknown) {
  const x = live.get(String(tab))
  if (x) x.heard = true
}

// every 2 s, whoever looks (main.ts): questions on screen noted, the ones moved past kept, the list tidied
export function unansweredTick(now = Date.now()) {
  const was = state.unanswered
  let list = was ?? []
  for (const t of state.tabs) {
    if (t.kind !== 'agent') continue
    const r = rt.get(t.id)
    const s = sessions.get(t.id)
    if (!projectOf(t.workspace)?.unanswered) {
      live.delete(t.id)
      continue
    }
    if (r?.status === 'waiting' && s && !s.exited) {
      const quiz = r.perm?.tool === 'AskUserQuestion' // claude's questions come as a PermissionRequest of their own
      const a = (r.perm && !quiz) || r.planAsk || secretHolds(r) ? undefined : s.ask()
      const q = a && (quiz || !a.tool) ? a.question?.trim() : undefined
      if (!q) continue
      if (live.get(t.id)?.q !== q) live.set(t.id, { q, options: a!.options.map(o => o.label), at: now })
      list = list.filter(u => !(u.ws === t.workspace && same(u.question, q))) // asked again: Needs you has it live
      continue
    }
    const seen = live.get(t.id)
    if (!seen) continue
    live.delete(t.id)
    if (seen.heard || !s || s.exited || !r || r.status === 'waiting') continue // answered, its tab ended
    const u: Unanswered = { id: randomBytes(4).toString('hex'), project: projectOf(t.workspace)!.id, ws: t.workspace, tab: t.id, question: seen.q, options: seen.options, at: seen.at }
    list = [...list.filter(x => !(x.ws === t.workspace && same(x.question, seen.q))), u]
    log(`${t.name}: moved past its question, kept for a late answer: ${seen.q.slice(0, 80)}`)
  }
  list = list
    .filter(u => {
      const w = state.workspaces.find(x => x.id === u.ws)
      const days = w && !w.archived ? projectOf(u.ws)?.unanswered : undefined
      return !!days && now - u.at < days * DAY
    })
    .slice(-MAX)
  if (list.length === (was?.length ?? 0) && list.every((u, i) => u === was![i])) return
  state.unanswered = list.length ? list : undefined
  save()
  changed()
}

// the card's: { id, answer } sends it to that agent (its tab gone: its workspace's agent), { id, dismiss } drops it;
// a project's setting: { project, days } (0: off)
export function unanswered(o: { id?: unknown; answer?: unknown; dismiss?: unknown; project?: unknown; days?: unknown }) {
  if (o.project !== undefined) {
    const p = findProject(String(o.project))
    const d = Number(o.days)
    if (!Number.isInteger(d) || d < 0 || d > 365) throw new Error('days: whole days, 0 (off) to 365')
    p.unanswered = d || undefined
    save()
    changed()
    return { days: d }
  }
  const u = state.unanswered?.find(x => x.id === o.id)
  if (!u) throw new Error('that question is gone (answered, dismissed, or past its days)')
  const drop = () => ((state.unanswered = state.unanswered?.filter(x => x.id !== u.id)), state.unanswered?.length || (state.unanswered = undefined), save(), changed())
  if (o.dismiss === true) return drop(), { dismissed: true }
  const answer = typeof o.answer === 'string' ? o.answer.replace(/\s+/g, ' ').trim() : ''
  if (!answer) throw new Error('answer? the words to send')
  const tab = state.tabs.find(t => t.id === u.tab && t.kind === 'agent' && sessions.get(t.id) && !sessions.get(t.id)!.exited)
  const r = send({ target: tab?.id ?? u.ws, text: `Earlier you asked: "${u.question.replace(/\s+/g, ' ')}" My answer: ${answer.slice(0, 4000)}`, whenIdle: true, steer: true })
  if (tab) touched(tab.id) // A132: your words: what comes of them is yours to hear
  drop()
  return r
}
