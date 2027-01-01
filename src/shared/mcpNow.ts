// C36: what an MCP server says of a call an agent waits on (its notifications/progress, mcpShare.ts), for the Reader's quiet
// line: the tool, how far, its message. The server's words: one line of plain text, cut; never the call's arguments or result
import type { McpNow } from './types.ts'

const line = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, 2000).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, max) : '')
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined)
export function mcpNowOf(tool: unknown, params: unknown): McpNow | undefined {
  const p = (params ?? {}) as { progress?: unknown; total?: unknown; message?: unknown }
  const [n, of, say] = [num(p.progress), num(p.total), line(p.message, 120)]
  if (n === undefined && !say) return undefined
  return { tool: line(tool, 60) || 'a tool', ...(say && { say }), ...(n !== undefined && { n }), ...(n !== undefined && !!of && { of }) }
}
const short = (x: number) => String(Math.round(x * 10) / 10)
export const mcpNowText = (m: McpNow) => [m.tool, m.n !== undefined && (m.of ? `${short(m.n)} of ${short(m.of)}` : short(m.n)), m.say].filter(Boolean).join(' · ')
