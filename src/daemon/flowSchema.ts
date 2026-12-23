// X22: what a workflow's block with a schema gives (shared/jsonSchema.ts; workflow.ts runs it): steps.<id>.answer and
// .json, the JSON; .json.<field>, each field ('' for one it left out). An answer that doesn't match is asked for once
// more; that one wrong too: the block's error way, every mismatch in the run's log
import { askJson, jsonFields, schemaCheck, schemaFields } from '../shared/jsonSchema.ts'
import { type Block, blockName, lastJson } from '../shared/workflow.ts'

export const ANSWER_MAX = 20000 // an answer kept in a variable
export const LOG_DETAIL = 4000 // an entry's detail (a prompt, an answer, a command's output) in the log
export const clip = (s: string, n = 100) => {
  const l = String(s ?? '').trim().split('\n')[0]
  return l.length > n ? `${l.slice(0, n - 1)}…` : l
}
// its schema's fields with nothing in them: a visit that gave no answer leaves none of an earlier one's
export const noFields = (b: Block): Record<string, string> => Object.fromEntries((b.schema ? schemaFields(b.schema) : []).map(f => [`steps.${b.id}.${f.name}`, '']))
const schemaVars = (b: Block, last: string, got?: { value?: unknown }): Record<string, string> => {
  const fields: Record<string, string> = got ? jsonFields(got.value) : {}
  return { ...noFields(b), [`steps.${b.id}.answer`]: got ? fields.json : last.slice(-ANSWER_MAX), ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [`steps.${b.id}.${k}`, v])) }
}
// an agent's turn's end: its answer as variables (masked: the run's scrub), its schema checked; errors: what doesn't
// match; noJson: JSON mode (json: yes) and none in it. A failed turn's isn't checked: its error way has its words
export function agentAnswer(b: Block, o: { last?: string; failed: boolean }, masked: (text: string) => string) {
  const words = String(o.last ?? '')
  if (b.schema) {
    const c = o.failed ? undefined : schemaCheck(b.schema, words, ANSWER_MAX)
    return { errors: c?.errors ?? [], vars: schemaVars(b, masked(words), c && !c.errors.length ? c : undefined) }
  }
  const j = b.json ? lastJson(words) : undefined
  // JSON: its start, as out:'s
  return { errors: [], noJson: !!b.json && j === undefined && !!words && !o.failed, vars: { [`steps.${b.id}.answer`]: j !== undefined ? masked(JSON.stringify(j)).slice(0, ANSWER_MAX) : masked(words).slice(-ANSWER_MAX) } }
}
// both answers wrong: every mismatch in the log, the first ones why it failed
export function unmatched(b: Block, errors: string[], log: (line: string, detail: string) => void) {
  log(`${blockName(b)}: its second answer doesn't match its schema either`, errors.slice(0, 50).join('\n') + (errors.length > 50 ? `\n… ${errors.length - 50} more` : ''))
  return `its answer doesn't match its schema, asked twice: ${clip(errors.slice(0, 3).join('; '), 200)}${errors.length > 3 ? ` (${errors.length} in all)` : ''}`
}
// an AI call's or a bot's answer, checked (workflow.ts' Got): ask sends it a text; stateless: one that keeps no chat
export async function typedSend(b: Block, prompt: string, stateless: boolean, ask: (text: string) => Promise<{ text: string; cost?: number }>, say: (line: string, detail?: string) => void, why: (e: unknown) => string) {
  let cost: number | undefined
  let n = 0
  try {
    const j = await askJson(async text => {
      if (n++) say(`${blockName(b)}: its answer doesn't match its schema: asked once more`, text)
      const a = await ask(text)
      if (a.cost) cost = (cost ?? 0) + a.cost
      return a.text
    }, prompt, b.schema!, stateless, ANSWER_MAX)
    const bad = j.errors.length > 0
    const vars = schemaVars(b, j.answer, bad ? undefined : j)
    return { exit: bad ? 'error' : 'ok', why: bad ? unmatched(b, j.errors, say) : clip(vars[`steps.${b.id}.json`], 120), vars, text: j.answer, cost }
  } catch (e) {
    if (!cost) throw e
    return { exit: 'error', why: why(e), vars: {}, cost } // the first answer was paid for
  }
}
