// A118: a worker's result as JSON: a bot's laki_new_workspace, laki_new_tab or laki_send with a schema. The ask for it goes
// with the prompt (every agent gets it), the schema stays on the tab (Tab.wants) till that turn ends: a match is told to
// the bot whole, one that doesn't is asked for once more in the same tab, then told with what didn't match. The Done
// check comes first (bots.ts calls typedEnd at a clean end only); your own message to that tab: the turn is yours
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fenced } from '../shared/fence.ts'
import { type Schema, schemaAgain, schemaAsk, schemaCheck, schemaGiven } from '../shared/jsonSchema.ts'
import type { Tab } from '../shared/types.ts'
import { log, state } from './core.ts'
import { send } from './queue.ts'
import { redact } from './share.ts'
import { save } from './stateSave.ts'
import { storageOf } from './storage.ts'
import { writeNoFollow } from './storageIO.ts'

const INLINE = 8 << 10 // the JSON in the bot's message at most; past it, a file
const AGAIN = schemaAgain([]).split(':')[0] // how the message that asks once more starts

// before anything starts: the schema read (a bad one throws), its ask at the end of the prompt, the parameter gone
export function typedAsk<P extends Record<string, unknown>>(bot: string | undefined, method: string, params: P): { params: P; schema?: Schema } {
  if (params.schema === undefined) return { params }
  if (!bot) throw new Error("schema: a bot's alone (laki_consult takes one)")
  const schema = schemaGiven(typeof params.schema === 'string' ? params.schema : JSON.stringify(params.schema))
  const key = method === 'send' ? 'text' : 'prompt'
  if (!String(params[key] ?? '').trim()) throw new Error('schema: it goes with a prompt')
  return { params: { ...params, schema: undefined, [key]: `${params[key]}\n\n${schemaAsk(schema)}` }, schema }
}
// it went: kept on the tab it went to, a new workspace's agent, each of a race's
export function typedOn(bot: string, method: string, params: { target?: unknown }, r: unknown, schema: Schema) {
  const ids = method === 'wsNew' || method === 'wsFan' ? [r].flat().flatMap(w => state.tabs.filter(t => t.workspace === (w as { id?: string })?.id && t.kind === 'agent').map(t => t.id)) : [(r as { tab?: string; id?: string } | undefined)?.tab ?? (r as { id?: string } | undefined)?.id ?? params.target]
  for (const t of state.tabs.filter(t => ids.includes(t.id))) {
    const follow = t.follows?.findLast(f => f.bot === bot && f.state !== 'told')?.id
    t.wants = { bot, schema, ...(follow && { follow }) }
  }
  save()
}
export function typedOff(id: string) {
  const tab = state.tabs.find(t => t.id === id)
  if (tab?.wants) delete tab.wants, save()
}
export type Typed = { bot: string; json?: string; path?: string; bad?: string }
// a turn of its ended as it should: its answer against the schema. again: asked once more, nobody told yet
export function typedEnd(tab: Tab, last?: string): Typed | 'again' | undefined {
  const w = tab.wants
  if (!w || (w.follow && tab.follows?.some(f => f.id === w.follow && f.state === 'queued'))) return // the turn before its message
  if (w.again && tab.queue?.some(q => q.startsWith(AGAIN))) return // asked again behind another's message: that turn's answer isn't it
  const c = schemaCheck(w.schema, last ?? '')
  if (c.errors.length && !w.again)
    try {
      const f = tab.follows?.find(x => x.id === w.follow) // queued behind another message, whose end uses up the wait so far: one of its own
      send({ target: tab.id, text: schemaAgain(c.errors), whenIdle: true, ...(f && { follow: { bot: f.bot, name: f.name, ...(f.thread && { thread: f.thread }) } }) })
      w.again = true
      save()
      return 'again'
    } catch (e) {
      log(`${tab.id}: not asked again for its JSON: ${(e as Error).message}`)
    }
  delete tab.wants
  save()
  if (c.errors.length) return { bot: w.bot, bad: c.errors.slice(0, 3).join('; ') }
  const json = redact(JSON.stringify(c.value))
  if (Buffer.byteLength(json) <= INLINE) return { bot: w.bot, json }
  try {
    const at = storageOf(state.workspaces.find(x => x.id === tab.workspace)!)
    if (!at) throw new Error('no storage folder on this Mac')
    const path = join(at, 'data', `result-${randomUUID().slice(0, 8)}.json`)
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    writeNoFollow(at, path, json)
    return { bot: w.bot, path }
  } catch (e) {
    log(`${tab.id}: its JSON not saved: ${(e as Error).message}`)
    return { bot: w.bot, json: `${json.slice(0, INLINE)}\n[cut: ${json.length} characters]` }
  }
}
// the event's words and quote: head what happened, rest the usual end of the line before the quote
export function typedSays(w: Typed | undefined, head: string, rest: string, quoted: string | undefined, quote: (s?: string) => string): [string | ((bot: string) => string), string | undefined] {
  if (!w) return [head + rest, quoted]
  if (w.bad) return [bot => (bot === w.bot ? `${head}. Asked twice, its answer doesn't match your schema. What didn't, and its answer:` : head + rest), `${w.bad}\n\n${quoted ?? '(no answer)'}`]
  return [bot => (bot !== w.bot ? `${head}${rest}${quote(quoted)}` : `${head}. Its result, as you asked${w.path ? `, too long for here: ${w.path}` : `:\n${fenced(w.json!)}`}`), undefined]
}
