// R170: Laki's own files it set aside, as Settings' Needs attention says them (health.ts): one it couldn't parse
// (<name>.broken-<ms>: R7) or read (<name>.unread-<ms>: R148), its store started empty since. Names only: none is opened
import { lstatSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import type { HealthRow } from '../shared/types.ts'

const NAME = /^(.+)\.(broken|unread)-(\d{13})$/
const DAYS = 30 * 86_400_000
const MOST = 50
// what each store is, in words; one not here: by its name
const WHAT: [RegExp, string][] = [
  [/^state\.json$/, "Laki's projects and workspaces"],
  [/^todo-list\.json$/, 'Your To-dos'],
  [/^prompts\.json$/, 'Your prompt history'],
  [/^notes\//, 'A note'],
  [/^ai-(chat\.json$|chats\/|agent-)/, 'A chat with Laki AI'],
  [/^bots\/[^/]+\/(chat\.json$|threads\/)/, "A bot's chat"],
  [/^bots\/[^/]+\/batches\.json$/, "A bot's batches"],
  [/^bots\//, "A bot's list of what's waiting"],
  [/^widget-data\/.*\.chat\.json$/, "An extension's chat"],
  [/^widget-data\//, "An extension's data"],
  [/^turns\//, "A workspace's kept turns"],
  [/^review-notes\//, "A workspace's review comments"],
  [/^consults\//, "A workspace's second opinions"],
  [/^workflow-/, "Workflows' events"],
  [/^usage-/, 'Usage history'],
  [/^mail\.json$/, "Agents' messages"],
  [/^canvas\.json$/, 'The canvas'],
]
// a folder's own entries, a link's never followed
const entries = (d: string) => {
  try {
    return lstatSync(d).isDirectory() ? readdirSync(d, { withFileTypes: true }) : []
  } catch {
    return []
  }
}
const under = (d: string) => entries(d).flatMap(e => (e.isDirectory() ? [join(d, e.name)] : []))

// the data folder's top level and the folders its stores are in, of the last 30 days: a row a kind of store, its newest
export function setAsideRows(dir: string, now = Date.now()): HealthRow[] {
  const bots = under(join(dir, 'bots'))
  const at = [dir, ...['notes', 'ai-chats', 'widget-data', 'turns', 'review-notes', 'consults'].map(n => join(dir, n)), ...bots, ...bots.map(b => join(b, 'threads')), ...under(join(dir, 'widget-data')).map(d => join(d, 'ws'))]
  const found: { path: string; of: string; at: number }[] = []
  for (const d of at)
    for (const e of d === dir ? readdirSync(d, { withFileTypes: true }) : entries(d)) {
      const m = e.isFile() ? NAME.exec(e.name) : null
      if (m && now - Number(m[3]) < DAYS) found.push({ path: join(d, e.name), of: relative(dir, join(d, m[1])), at: Number(m[3]) })
      if (found.length >= MOST) break
    }
  const kinds = new Map<string, typeof found>()
  for (const f of found.sort((a, b) => b.at - a.at)) (k => kinds.set(k, [...(kinds.get(k) ?? []), f]))(WHAT.find(([re]) => re.test(f.of))?.[1] ?? basename(f.of))
  return [...kinds].map(([what, [f, ...more]]) => {
    const when = new Date(f.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    const since = f.of === 'state.json' ? 'its newest good copy was used' : 'started empty'
    return { id: `aside:${relative(dir, f.path)}`, what: `${what} couldn't be read on ${when}${more.length ? ` (and ${more.length} more)` : ''}: ${since}, the file is kept`, section: 'general', path: f.path }
  })
}
