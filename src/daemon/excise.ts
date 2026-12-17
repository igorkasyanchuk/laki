// Context Surgery: a Claude Code chat forked under a new session id with the heavy tool outputs you picked cut to one
// line each, then resumed in a tab of its own, so the agent goes on with what it knew minus what filled its context.
// The fork is a new file beside the chat (<new id>.jsonl, 0600, never one that's there); the chat itself is only read.
// Each line as it was but its sessionId (the new id) and a picked tool_result's content (and its toolUseResult, Claude
// Code's full copy of it) as the stub; uuid and parentUuid as they were, so the chat's tree is the same. A line that
// isn't JSON stays as it is. Read and written a line at a time: a chat of hundreds of MB never in memory whole.
import { randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'
import { addTab, chatFile, findTab, presetNamed } from './core.ts'

export const STUB = (n: number) => `[Trimmed by Laki Context Surgery: ${n} bytes removed]`
const ID = /^[\w-]{1,100}$/
type Line = { sessionId?: unknown; message?: { content?: unknown }; toolUseResult?: unknown }
type Block = { type?: unknown; id?: unknown; name?: unknown; input?: unknown; tool_use_id?: unknown; content?: unknown }
const blocksOf = (j: Line): Block[] => (Array.isArray(j?.message?.content) ? (j.message!.content as Block[]).filter(b => b && typeof b === 'object') : [])

async function* linesOf(path: string) {
  const input = createReadStream(path, { encoding: 'utf8' })
  const rl = createInterface({ input, crlfDelay: Infinity })
  try {
    yield* rl
  } finally {
    rl.close()
    input.destroy()
  }
}
const parse = (line: string): Line | undefined => {
  try {
    const j = JSON.parse(line)
    return j && typeof j === 'object' ? j : undefined
  } catch {
    return undefined
  }
}

// the fork: <new id>.jsonl beside src; trimmed: how many tool outputs were cut, removed: the bytes that went
export async function exciseClaudeJsonl(src: string, ids: Set<string>, newId: string): Promise<{ path: string; trimmed: number; removed: number }> {
  if (!ID.test(newId)) throw new Error('a session id, never a path')
  const path = join(dirname(src), `${newId}.jsonl`)
  const out = createWriteStream(path, { flags: 'wx', mode: 0o600 }) // never one that's there
  await once(out, 'open')
  let trimmed = 0
  let ok = false
  try {
    for await (const line of linesOf(src)) {
      const j = line.trim() ? parse(line) : undefined
      let text = line
      if (j) {
        if ('sessionId' in j) j.sessionId = newId
        let cut = false
        for (const b of blocksOf(j))
          if (b.type === 'tool_result' && typeof b.tool_use_id === 'string' && ids.has(b.tool_use_id)) {
            b.content = STUB(Buffer.byteLength(JSON.stringify(b.content ?? '')))
            cut = true
            trimmed++
          }
        if (cut && 'toolUseResult' in j) j.toolUseResult = STUB(Buffer.byteLength(JSON.stringify(j.toolUseResult ?? '')))
        text = JSON.stringify(j)
      }
      if (!out.write(`${text}\n`)) await once(out, 'drain')
    }
    ok = true
  } finally {
    out.end()
    await finished(out).catch(() => {}) // an error before (a full disk): it has ended already, never a wait for good
    if (!ok) rmSync(path, { force: true }) // no half a chat left beside it
  }
  return { path, trimmed, removed: Math.max(0, statSync(src).size - statSync(path).size) }
}

// the chat's heavy tool outputs, biggest first (limit, MIN bytes and up): each its tool_use_id, its tool and what it
// was called on (a path, a command), its size; tokens: ≈ a 4th of the bytes
export type Heavy = { id: string; tool: string; what: string; bytes: number }
const MIN = 2048
export async function heavyOf(src: string, limit = 15): Promise<Heavy[]> {
  const calls = new Map<string, { tool: string; what: string }>()
  const sizes = new Map<string, number>()
  for await (const line of linesOf(src)) {
    const j = line.includes('"tool_') ? parse(line) : undefined
    if (!j) continue
    for (const b of blocksOf(j)) {
      if (b.type === 'tool_use' && typeof b.id === 'string') {
        const i = (b.input ?? {}) as Record<string, unknown>
        const what = [i.file_path, i.path, i.command, i.pattern, i.url, i.query].find(x => typeof x === 'string') as string | undefined
        calls.set(b.id, { tool: String(b.name ?? 'tool'), what: (what ?? '').replace(/\s+/g, ' ').slice(0, 120) })
      } else if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') sizes.set(b.tool_use_id, (sizes.get(b.tool_use_id) ?? 0) + Buffer.byteLength(JSON.stringify(b.content ?? '')))
    }
  }
  return [...sizes]
    .filter(([, n]) => n >= MIN)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, bytes]) => ({ id, bytes, ...(calls.get(id) ?? { tool: 'tool', what: '' }) }))
}

// contextExcise: a Claude tab's chat. No ids: its heavy tool outputs (the Spend section's list). ids: the fork, resumed
// in a new tab of the same workspace (and account), named "<its name> (trimmed)"; the tab you were in goes on as it was
export async function contextExcise(p: { tab: string; ids?: unknown }) {
  const tab = findTab(String(p?.tab ?? ''))
  if (tab.preset !== 'claude') throw new Error(`${tab.name}: Claude Code's chats only`)
  const f = chatFile(tab)
  if (!f) throw new Error(`${tab.name} has no chat to read yet`)
  if (f.kept) throw new Error(`${tab.name}: its chat is only Laki's copy now, which Claude Code can't resume`)
  if (p.ids === undefined) return { heavy: await heavyOf(f.file) }
  const ids = Array.isArray(p.ids) ? p.ids.filter((x): x is string => typeof x === 'string' && ID.test(x)) : []
  if (!ids.length) throw new Error('which tool outputs? (the ids its list gives)')
  const id = randomUUID()
  const r = await exciseClaudeJsonl(f.file, new Set(ids), id)
  if (!r.trimmed) {
    rmSync(r.path, { force: true })
    throw new Error('none of those tool outputs is in its chat now')
  }
  const { model, effort, perm, fast, subagents, sandbox, account } = tab // as it ran
  const t = addTab(tab.workspace, { preset: tab.profile && presetNamed(tab.profile) ? tab.profile : tab.preset, resume: id, name: `${tab.name.slice(0, 30)} (trimmed)`, model, effort, perm, fast, subagents, sandbox, account })
  return { tab: t.id, trimmed: r.trimmed, removed: r.removed }
}
