// R10: a bot's Done: line (bots.ts botsWake: its answer to a wake-up) that says what changed and where, by rule, no
// model asked: past "Done:", 6 words at least that aren't filler ("task complete", "see above"), not only refs (a SHA,
// #12), and not the task's own words again (its workspaces' names). One that fails gets one follow-up from Laki
// (DONE_ASK), its answer taken as it is: never a loop. Pure: test/bots.test.ts
import type { BotFocus } from './types.ts'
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
export type DoneWs = { name: string; pr?: { number: number; checks?: string; conflict?: boolean /* an open one's */ }; check?: string; running?: string[]; waiting?: string[] }
export function doneFacts(list: DoneWs[], focus?: BotFocus): string | undefined {
  for (const w of list) if (w.pr?.checks === 'fail') return `PR #${w.pr.number} checks failing (${w.name})`
  for (const w of list) if (w.pr?.conflict) return `PR #${w.pr.number} conflicts with its base (${w.name})`
  for (const w of list) if (w.check === 'failed' || w.check === 'over') return `Done check failed (${w.name})`
  for (const w of list) if (w.running?.length) return `${w.running[0]} still running (${w.name})`
  for (const w of list) if (w.waiting?.length) return `${w.waiting[0]} waiting for an answer (${w.name})`
  for (const w of list) if (w.pr?.checks === 'pending') return `PR #${w.pr.number} checks still running (${w.name})`
  for (const w of list) if (w.check === 'checking') return `Done check still running (${w.name})`
  return focusFact(focus) // A107: what its chat works on, not all checked
}
export const DONE_FACT = (fact: string) => `[Laki] Not done yet: ${fact}. Laki keeps following it; say Done: again once it's so.`
