// R10: a bot's Done: line (bots.ts botsWake: its answer to a wake-up) that says what changed and where, by rule, no
// model asked: past "Done:", 6 words at least that aren't filler ("task complete", "see above"), not only refs (a SHA,
// #12), and not the task's own words again (its workspaces' names). One that fails gets one follow-up from Laki
// (DONE_ASK), its answer taken as it is: never a loop. Pure: test/bots.test.ts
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
