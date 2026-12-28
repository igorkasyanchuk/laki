// R10: a bot's Done: line (bots.ts botsWake: its answer to a wake-up) that says what changed and where, by rule, no
// model asked: past "Done:", 6 words at least that aren't filler ("task complete", "see above"), not only refs (a SHA,
// #12), and not the task's own words again (its workspaces' names). One that fails gets one follow-up from Laki
// (DONE_ASK), its answer taken as it is: never a loop. Pure: test/bots.test.ts
import type { BotFocus, CheckRun, ProofFacts, Stat } from './types.ts'
import { focusFact } from './botFocus.ts'

export const DONE_ASK = '[Laki] Your Done: line says too little. Say what changed and where (a PR, a workspace, or a file), in one line that starts with "Done:".'
const FILLER = new Set('done task tasks complete completed finished finish fixed all the a an is was it its this that now see above below as requested asked ok okay good everything work job and of to in on for with has been have i we my successfully fully just here there yes'.split(' '))
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}#]+/gu, ' ').trim().split(' ').filter(Boolean)
const isRef = (w: string) => /^#?\d+$/.test(w) || /^(?=[0-9a-f]*\d)[0-9a-f]{7,40}$/.test(w)
export function doneOk(line: string, task?: string): boolean {
  const left = words(line.replace(/^\s*done:\s*/i, '')).filter(w => !FILLER.has(w))
  if (left.length < 6 || left.every(isRef)) return false
  const t = new Set(task ? words(task) : [])
  return !t.size || left.filter(w => !t.has(w)).length >= 3 // the task's words again, a word or two more: says nothing new
}
// A68: what its workspaces say against a Done: (its PR's checks failing, a Done check failed (R152: past its tries too), an agent still at work;
// R82: an agent waiting for the user, its PR's checks still running, a Done check still running): the first one, else
// none. Pure: test/bots.test.ts. DONE_FACT is the one line Laki sends then, once a wake-up
export type DoneWs = { name: string; pr?: { number: number; checks?: string; conflict?: boolean /* an open one's */ }; check?: string; running?: string[]; waiting?: string[]; failed?: string[]; limit?: string[]; queued?: string[]; capOver?: boolean; pending?: boolean; setupFail?: boolean; closed?: number /* its PR, closed unmerged */ }
// R179: also a turn that failed or hit its limit, messages still to go to an agent, a workspace over its spend cap, one
// whose agent hasn't started, a setup script that failed, its PR closed unmerged; batches: the bot's own, not ended
export function doneFacts(list: DoneWs[], focus?: BotFocus, batches: { title: string; left: number }[] = []): string | undefined {
  for (const w of list) if (w.pr?.checks === 'fail') return `PR #${w.pr.number} checks failing (${w.name})`
  for (const w of list) if (w.pr?.conflict) return `PR #${w.pr.number} conflicts with its base (${w.name})`
  for (const w of list) if (w.check === 'failed' || w.check === 'over') return `Done check failed (${w.name})`
  for (const w of list) if (w.check === 'known') return `Done check red, not by its change (${w.name})` // F172: redBefore
  for (const w of list) if (w.check === 'unchecked') return `Done check didn't run (${w.name})`
  for (const w of list) if (w.closed) return `PR #${w.closed} was closed without a merge (${w.name})`
  for (const w of list) if (w.setupFail) return `the setup script failed (${w.name})`
  for (const w of list) if (w.failed?.length) return `${w.failed[0]}'s last turn failed (${w.name})`
  for (const w of list) if (w.limit?.length) return `${w.limit[0]} is at its plan limit (${w.name})`
  for (const w of list) if (w.capOver) return `the workspace is over its spend cap (${w.name})`
  for (const w of list) if (w.pending) return `its agent hasn't started yet (${w.name})`
  for (const w of list) if (w.running?.length) return `${w.running[0]} still running (${w.name})`
  for (const w of list) if (w.waiting?.length) return `${w.waiting[0]} waiting for an answer (${w.name})`
  for (const w of list) if (w.queued?.length) return `${w.queued[0]} has messages still to be read (${w.name})`
  for (const w of list) if (w.pr?.checks === 'pending') return `PR #${w.pr.number} checks still running (${w.name})`
  for (const w of list) if (w.check === 'checking') return `Done check still running (${w.name})`
  for (const b of batches) if (b.left) return `the batch “${b.title}” has ${b.left} step${b.left === 1 ? '' : 's'} left`
  return focusFact(focus) // A107: what its chat works on, not all checked
}
export const DONE_FACT = (fact: string) => `[Laki] Not done yet: ${fact}. Laki keeps following it; say Done: again once it's so.`
// R179: a Done: that still doesn't hold after that: to whoever asked, in words, or as a run's failure (schedule.ts botEnded)
export const againstSaid = (r: { against?: string }) => (r.against ? `its Done: doesn't hold: ${r.against}` : undefined)
export const againstErr = (r: { against?: string }) => (s => (s ? Object.assign(new Error(s), { against: true as const }) : undefined))(againstSaid(r))
// A120: Laki's own line on what changed, at a turn's clean end; undefined: not known (no git, not read in time).
// ponytail: the branch's against its base, what isn't committed too, not that turn's alone: it says no turn did it
// based: false where there's no base (the project's own folder, against HEAD): a commit of that turn isn't in it, so none isn't said
export function changedLine(s?: Pick<Stat, 'add' | 'del' | 'files' | 'dirty'> | null, based = true) {
  if (!s) return
  if (!s.files) return s.dirty ? `no file changed against its base, ${s.dirty} not committed` : based ? 'no file changed' : undefined
  return `+${s.add} −${s.del} in ${s.files} file${s.files === 1 ? '' : 's'}${s.dirty ? `, ${s.dirty} not committed` : ''}`
}
// A108: what a passed Done check left for the bot to weigh: its reviewer's notes, what of the ask isn't in the diff, the
// tests it passed on weakened. None: undefined. Never against a Done: by itself (doneFacts): the bot decides
const clip = (s: string) => (s.length > 200 ? `${s.slice(0, 199)}…` : s)
export function checkSays(run?: Pick<CheckRun, 'review' | 'asked'>, facts?: Pick<ProofFacts, 'weakened'>) {
  const notes = run?.review?.state === 'note' ? (run.review.note ?? '').split('\n').map(l => l.trim()).filter(Boolean) : []
  const left = (run?.asked?.items ?? []).filter(x => !x.done && !x.unknown /* R301: not all of the diff was read */).map(x => x.text)
  const weakened = facts?.weakened ?? 0
  const many = (n: number, one: string) => n > 0 && `${n} ${one}${n === 1 ? '' : 's'}`
  const head = [many(notes.length, 'review note'), left.length > 0 && `${left.length} not done`, many(weakened, 'weakened test')].filter(Boolean).join(', ')
  if (!head) return
  const list = (what: string, l: string[], most: number) => l.length > 0 && `${what}:\n${l.slice(0, most).map(x => `- ${clip(x)}`).join('\n')}${l.length > most ? `\n- and ${l.length - most} more` : ''}`
  return { head, body: [list('Review notes', notes, 5), list('Asked for, not done', left, 8)].filter(Boolean).join('\n'), notes: notes.length, left: left.length, weakened }
}
