// What fills a claude tab's context window (the status bar's context meter, its menu's What fills it): the parts and
// their tokens. Claude's own /context figures when the chat ran it since its last compact (its output is in the
// transcript; as of then, said so); else estimates from the transcript since that compact: what the first answer read
// before any message of yours (the system prompt, tools, MCP servers' tools and memory files), the skills it loaded
// (the Skill tool's calls and what they read), pictures and documents attached, and the conversation, all scaled to
// the tokens the meter says are in use, and what's free. Read when asked: never polled
import { closeSync, fstatSync, openSync, readSync } from 'node:fs'
import type { CtxParts } from '../shared/types.ts'
import { state } from './core.ts'
import { meterFile, meterView } from './meters.ts'

type CtxPart = CtxParts['parts'][number]
const READ = 8 << 20 // a transcript's last 8 MB: a chat since its last compact fits (ponytail: a longer one's start is an estimate's)
const PIC = 1600 // a picture's tokens, about (claude's: width × height / 750, at most about 1,600)

const num = (s: string, unit = '') => Math.round(parseFloat(s.replace(/,/g, '')) * (unit.toLowerCase() === 'k' ? 1e3 : unit.toLowerCase() === 'm' ? 1e6 : 1))
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => (x && typeof x === 'object' ? textOf((x as { text?: unknown; content?: unknown }).text ?? (x as { content?: unknown }).content ?? (typeof (x as { input?: unknown }).input === 'object' ? JSON.stringify((x as { input: unknown }).input) : '')) : '')).join('\n') : '')
// /context's lines: "⛁ System prompt: 2.9k tokens (1.5%)", "⛶ Free space: 132k (66.0%)"
export function contextSaid(out: string): CtxPart[] {
  const parts: CtxPart[] = []
  for (const l of out.replace(/\x1b\[[\d;]*m/g, '').split('\n')) {
    const m = /^[^A-Za-z]*([A-Za-z][A-Za-z /()-]{1,40}?):\s*([\d.,]+)\s*([kKmM])?\s*(?:tokens)?\s*\(\s*[\d.]+%\s*\)/.exec(l)
    if (m) parts.push({ name: m[1].trim(), tokens: num(m[2], m[3]) })
  }
  return parts
}
// the transcript's lines (JSONL), from its last compact on: the parts, scaled to used
export function partsOf(lines: string[], used: number, max: number): CtxParts {
  let from = 0
  lines.forEach((l, i) => l.includes('"compact_boundary"') && (from = i + 1))
  const seg = lines.slice(from)
  let said: { parts: CtxPart[]; at?: string } | undefined
  let base = 0 // the first answer's input: what it read before anything you said, with your first message
  let first = 0 // that first message's characters
  const chars = { conversation: 0, skills: 0 }
  let pics = 0
  const skillIds = new Set<string>()
  for (const l of seg) {
    let j: { type?: string; timestamp?: string; message?: { role?: string; content?: unknown; usage?: Record<string, number> } }
    try {
      j = JSON.parse(l)
    } catch {
      continue
    }
    const c = j.message?.content
    const text = textOf(c)
    if (j.type === 'user' && /^\s*Base directory for this skill:/.test(text)) {
      chars.skills += text.length // a skill's SKILL.md, as the Skill tool put it in
      continue
    }
    if (j.type === 'user' && text.includes('<local-command-stdout>')) {
      const p = contextSaid(text)
      if (p.length >= 3) said = { parts: p, ...(j.timestamp && { at: j.timestamp }) }
      continue
    }
    if (j.type === 'assistant' && !base && j.message?.usage) {
      const u = j.message.usage
      base = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
    }
    if (Array.isArray(c))
      for (const x of c as { type?: string; name?: string; id?: string; tool_use_id?: string; content?: unknown; source?: { data?: string } }[]) {
        if (x?.type === 'image') pics++
        else if (x?.type === 'document') chars.conversation += (x.source?.data?.length ?? 0) * 0.75 // a PDF's bytes, about
        else if (x?.type === 'tool_use' && x.name === 'Skill') skillIds.add(x.id ?? ''), (chars.skills += JSON.stringify(x).length)
        else if (x?.type === 'tool_result' && skillIds.has(x.tool_use_id ?? '')) chars.skills += textOf(x.content).length
        else chars.conversation += x?.type === 'tool_use' ? JSON.stringify(x).length : textOf([x]).length
      }
    else chars.conversation += text.length
    if (j.type === 'user' && !base) first += text.length
  }
  if (said) {
    const free = said.parts.find(p => /^free/i.test(p.name))
    return { used, max, parts: said.parts.filter(p => p !== free), est: false, ...(said.at && { at: said.at }) }
  }
  const system = Math.max(0, Math.min(used, base - Math.round(first / 4)))
  const rest = Math.max(0, used - system)
  const att = Math.min(rest, pics * PIC)
  const conv = chars.conversation / 4, sk = chars.skills / 4
  const skills = conv + sk > 0 ? Math.round(((rest - att) * sk) / (conv + sk)) : 0
  return { used, max, est: true, parts: [{ name: 'System prompt and tools', tokens: system }, { name: 'Skills', tokens: skills }, { name: 'Attachments', tokens: att }, { name: 'Conversation', tokens: rest - att - skills }] }
}

export function contextParts(p: { tab?: unknown }): CtxParts {
  const t = state.tabs.find(x => x.id === p.tab)
  if (!t || t.preset !== 'claude') throw new Error("a claude tab's: its transcript says what fills it")
  const ctx = meterView(t).context
  const file = meterFile(t)
  if (!ctx?.max || !file) throw new Error('its chat has said nothing yet')
  const fd = openSync(file, 'r')
  try {
    const size = fstatSync(fd).size
    const n = Math.min(size, READ)
    const buf = Buffer.alloc(n)
    readSync(fd, buf, 0, n, size - n)
    const lines = buf.toString('utf8').split('\n')
    if (n < size) lines.shift() // half a line
    return partsOf(lines, ctx.used ?? 0, ctx.max)
  } finally {
    closeSync(fd)
  }
}
